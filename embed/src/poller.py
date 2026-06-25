import json
import random
import signal
import threading
import time
import types
import uuid
from multiprocessing.synchronize import Event as MpEvent
from typing import cast

import os

import httpx
import joblib
import msgpack
import numpy as np
import psycopg2
import psycopg2.extensions
import zmq
from config import (
    DATABASE_URL,
    IMAGE_PROXIES,
    INFERENCE_ZMQ_ADDR,
    PRODUCT_COLL,
    setup_logger,
)
from qdrant_client.models import PointStruct
from utils import ensure_collections, qd

log = setup_logger(__name__)
axios = httpx.Client(timeout=10.0)

try:
    MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
    clf = joblib.load(os.path.join(MODELS_DIR, "category_model.joblib"))
    le = joblib.load(os.path.join(MODELS_DIR, "label_encoder.joblib"))
except Exception as e:
    log.error(f"Failed to load classification models: {e}")
    raise


def log_fail(id_val: str, reason: str, typ: str = "product") -> None:
    log.error(
        f"{typ} failed",
        extra={"extra_data": {"type": typ, "id": id_val, "reason": reason}},
    )


def _mark_product_failed(pid: str, conn: psycopg2.extensions.connection) -> None:
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT retry_count FROM products WHERE id = %s", [pid])
            row = cur.fetchone()
            if row:
                rc = (row[0] or 0) + 1
                delay_sec = min((2**rc) * 15, 86400)
                cur.execute(
                    "UPDATE products SET retry_count = %s, retry_after = NOW() + make_interval(secs => %s) WHERE id = %s",
                    [rc, delay_sec, pid],
                )
    except Exception as e:
        log.error(f"failed to update retry state for {pid}: {e}")


def _fetch_image(url: str) -> bytes:
    if IMAGE_PROXIES:
        url = f"{random.choice(IMAGE_PROXIES)}{url}"

    hdrs = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Accept-Encoding": "gzip, deflate, br",
    }

    r = axios.get(url, headers=hdrs)
    r.raise_for_status()

    return r.content


def process_product(
    pid: str, conn: psycopg2.extensions.connection, zmq_sock: zmq.Socket
) -> None:
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT title, images, gender, currency, deleted_at, price FROM products WHERE id = %s",
                [pid],
            )
            row = cur.fetchone()
            if not row:
                log_fail(pid, "not found in db")
                return

            title, imgs_json, gender, currency, deleted_at, price = row

            if deleted_at is not None:
                qid = str(uuid.uuid5(uuid.NAMESPACE_DNS, pid))
                qd.delete(collection_name=PRODUCT_COLL, points_selector=[qid])
                log.info(f"deleted pid={pid} from qdrant")
                cur.execute(
                    "UPDATE products SET embedded_at = NOW(), retry_count = 0, retry_after = NULL WHERE id = %s",
                    [pid],
                )
                return

            imgs = (
                imgs_json
                if isinstance(imgs_json, list)
                else json.loads(imgs_json)
                if imgs_json
                else []
            )
            if isinstance(imgs, str):
                imgs = [imgs]
            if not imgs or not isinstance(imgs, list):
                log_fail(pid, "no images")
                _mark_product_failed(pid, conn)
                return

            url: str = imgs[0]
            img_bytes = _fetch_image(url)

            req_payload = {"text": title, "image_bytes": img_bytes}
            req_id = pid.encode("utf-8")
            zmq_sock.send_multipart([req_id, msgpack.packb(req_payload)])

            # Use poller for short recv timeout
            poller = zmq.Poller()
            poller.register(zmq_sock, zmq.POLLIN)

            res_bytes = None
            start_time = time.time()
            # Loop to discard stale responses from previous timeouts
            while True:
                remaining_ms = int((300.0 - (time.time() - start_time)) * 1000)
                if remaining_ms <= 0:
                    break

                socks = dict(poller.poll(remaining_ms))
                if zmq_sock in socks:
                    parts = zmq_sock.recv_multipart()
                    if len(parts) == 2 and parts[0] == req_id:
                        res_bytes = parts[1]
                        break
                else:
                    break

            if res_bytes is None:
                raise Exception("Timeout waiting for inference")

            res = msgpack.unpackb(res_bytes)

            if res.get("error"):
                raise Exception(f"Inference error: {res['error']}")

            img_vec = res.get("image")
            txt_vec = res.get("text")

            if not img_vec or not txt_vec:
                raise Exception("Missing vectors in response")

            # Predict the true category using combined embeddings
            X = np.array([img_vec + txt_vec], dtype=np.float32)
            probs = clf.predict_proba(X)[0]
            max_prob = np.max(probs)

            if max_prob < 0.85:
                predicted_category = "Uncategorized"
                log.info(f"pid={pid} low confidence ({max_prob:.2f}), skipping Qdrant and marking Uncategorized")
                
                with conn.cursor() as cur2:
                    cur2.execute(
                        "UPDATE products SET category = %s, embedded_at = NOW(), retry_count = 0, retry_after = NULL WHERE id = %s",
                        [predicted_category, pid],
                    )
            else:
                pred_idx = np.argmax(probs)
                predicted_category = le.inverse_transform([pred_idx])[0]

                qid = str(uuid.uuid5(uuid.NAMESPACE_DNS, pid))
                qd.upsert(
                    collection_name=PRODUCT_COLL,
                    points=[
                        PointStruct(
                            id=qid,
                            vector={"img": img_vec, "txt": txt_vec},
                            payload={
                                "pid": pid,
                                "category": predicted_category,
                                "gender": gender,
                                "currency": currency,
                                "price": price,
                            },
                        )
                    ],
                )
                with conn.cursor() as cur2:
                    cur2.execute(
                        "UPDATE products SET category = %s, embedded_at = NOW(), retry_count = 0, retry_after = NULL WHERE id = %s",
                        [predicted_category, pid],
                    )

    except psycopg2.Error as e:
        raise e
    except httpx.HTTPStatusError as e:
        conn.rollback()
        log.warning(f"HTTP error fetching image for product {pid}: {e}")
        _mark_product_failed(pid, conn)
        conn.commit()
    except Exception as e:
        log_fail(pid, str(e))
        conn.rollback()
        _mark_product_failed(pid, conn)
        conn.commit()


def start_poller(shutdown_event: threading.Event | MpEvent | None = None) -> None:
    log.info("Poller starting")
    ensure_collections()

    standalone_shutdown = threading.Event()
    if shutdown_event is None:

        def handle_sig(sig: int, frame: types.FrameType | None) -> None:
            standalone_shutdown.set()

        signal.signal(signal.SIGINT, handle_sig)
        signal.signal(signal.SIGTERM, handle_sig)
        event_to_check = standalone_shutdown
    else:
        event_to_check = shutdown_event

    ctx = zmq.Context()
    zmq_sock = ctx.socket(zmq.DEALER)
    zmq_sock.connect(INFERENCE_ZMQ_ADDR)

    conn = psycopg2.connect(cast(str, DATABASE_URL))
    conn.autocommit = False

    while not event_to_check.is_set():
        try:
            with conn.cursor() as cur:
                cur.execute("""
                    SELECT id
                    FROM products
                    WHERE embedded_at IS NULL
                      AND (retry_after IS NULL OR retry_after <= NOW())
                    ORDER BY id ASC
                    LIMIT 1
                    FOR UPDATE SKIP LOCKED
                """)
                row = cur.fetchone()
                if row:
                    pid = row[0]
                    process_product(pid, conn, zmq_sock)
                    conn.commit()
                    continue
                else:
                    conn.rollback()

        except psycopg2.Error as e:
            log.error("DB Error, reconnecting", extra={"extra_data": {"error": str(e)}})
            if event_to_check.wait(1):
                break
            try:
                conn.close()
            except Exception:
                pass
            try:
                conn = psycopg2.connect(cast(str, DATABASE_URL))
                conn.autocommit = False
            except Exception as conn_err:
                log.error(
                    "Reconnection failed",
                    extra={"extra_data": {"error": str(conn_err)}},
                )
        except Exception as e:
            log.error(f"Unexpected loop error: {e}")

        if event_to_check.wait(60):  # poll every 60s if no work
            break

    zmq_sock.close()
    ctx.term()
    log.info("Poller shut down")


if __name__ == "__main__":
    start_poller()
