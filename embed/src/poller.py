import json
import os
import random
import signal
import threading
import time
import types
import uuid
from multiprocessing.synchronize import Event as MpEvent
from typing import cast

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
    INFERENCE_TIMEOUT,
    INFERENCE_ZMQ_ADDR,
    setup_logger,
)
from exceptions import PollerError

log = setup_logger(__name__)
axios = httpx.Client(timeout=10.0, follow_redirects=True)

try:
    MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
    clf = joblib.load(os.path.join(MODELS_DIR, "category_model.joblib"))
    le = joblib.load(os.path.join(MODELS_DIR, "label_encoder.joblib"))
    gender_clf = joblib.load(os.path.join(MODELS_DIR, "gender_model.joblib"))
    gender_le = joblib.load(os.path.join(MODELS_DIR, "gender_label_encoder.joblib"))
except Exception as e:
    log.error(f"Failed to load classification models: {e}")
    raise


def log_fail(id_val: str, reason: str, typ: str = "product") -> None:
    log.error(
        f"{typ} failed",
        extra={"extra_data": {"type": typ, "id": id_val, "reason": reason}},
    )


def _vec_literal(vec: list[float]) -> str:
    return "[" + ",".join(repr(float(v)) for v in vec) + "]"


def _reject(pid: str, conn: psycopg2.extensions.connection) -> None:
    """Mark a product for admin review. Content is kept so it can be fixed.

    Rejected is excluded from feed/similar (Published-only), skipped by the
    scraper (upsert guards on status == 'Rejected'), and not re-picked by the
    poller (Pending-only). Admin can find and fix it via ?status=Rejected.
    """
    try:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE products SET status = 'Rejected' WHERE id = %s",
                [pid],
            )
        conn.commit()
    except psycopg2.Error as e:
        conn.rollback()
        log.warning(f"failed to reject {pid}: {e}")


def _snooze(pid: str, conn: psycopg2.extensions.connection) -> None:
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
        conn.commit()
    except psycopg2.Error as e:
        conn.rollback()
        log.warning(f"failed to update retry state for {pid}: {e}")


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
    pid: str, conn: psycopg2.extensions.connection, zmq_sock: "zmq.Socket[bytes]"
) -> None:
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT title, images, gender FROM products WHERE id = %s",
                [pid],
            )
            row = cur.fetchone()
        # Release the read transaction immediately: the pick query's FOR UPDATE
        # lock (and this connection's open transaction) must not span the slow
        # image fetch / inference below.
        conn.rollback()

        if not row:
            log_fail(pid, "not found in db")
            return

        title, imgs_json, scraper_gender = row

        if not title or not str(title).strip():
            log_fail(pid, "empty title")
            _reject(pid, conn)
            return

        if isinstance(imgs_json, list):
            imgs = imgs_json
        elif imgs_json:
            try:
                imgs = json.loads(imgs_json)
            except json.JSONDecodeError:
                imgs = [imgs_json]
        else:
            imgs = []

        if isinstance(imgs, str):
            imgs = [imgs]

        if not imgs or not isinstance(imgs, list):
            log_fail(pid, "no images")
            _snooze(pid, conn)
            return

        url: str = imgs[0]
        img_bytes = _fetch_image(url)

        req_payload = {"text": title, "image_bytes": img_bytes}
        req_id = f"{pid}:{uuid.uuid4().hex}".encode("utf-8")
        zmq_sock.send_multipart([req_id, msgpack.packb(req_payload)])

        # Use poller for short recv timeout
        poller = zmq.Poller()
        poller.register(zmq_sock, zmq.POLLIN)

        res_bytes = None
        start_time = time.time()
        while True:
            remaining_ms = int((INFERENCE_TIMEOUT - (time.time() - start_time)) * 1000)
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
            raise PollerError("Timeout waiting for inference")

        res = msgpack.unpackb(res_bytes)

        if error := res.get("error"):
            raise PollerError(f"Inference error: {error}")

        img_vec = res.get("image")
        txt_vec = res.get("text")

        if not img_vec or not txt_vec:
            raise PollerError("Missing vectors in response")

        img_vec = list(img_vec)
        txt_vec = list(txt_vec)
        if len(img_vec) != 512 or len(txt_vec) != 512:
            raise PollerError(
                f"Unexpected vector dimensions image={len(img_vec)} text={len(txt_vec)}"
            )
        if not np.isfinite(img_vec).all() or not np.isfinite(txt_vec).all():
            raise PollerError("Non-finite vectors in response")

        X = np.array([img_vec + txt_vec], dtype=np.float32)
        probs = clf.predict_proba(X)[0]
        max_prob = np.max(probs)

        gender_probs = gender_clf.predict_proba(X)[0]
        gender_max_prob = np.max(gender_probs)
        gender_pred_idx = np.argmax(gender_probs)
        predicted_gender = gender_le.inverse_transform([gender_pred_idx])[0]

        img_vec_str = _vec_literal(img_vec)
        txt_vec_str = _vec_literal(txt_vec)

        pred_idx = np.argmax(probs)
        predicted_category = le.inverse_transform([pred_idx])[0]

        status = "Published"
        if max_prob < 0.85:
            predicted_category = "Uncategorized"
            status = "NeedsReview"
            log.info(
                f"pid={pid} low category confidence ({max_prob:.2f}), marking NeedsReview"
            )
        elif predicted_category == "Garbage":
            status = "Rejected"

        final_gender = scraper_gender

        # Rejected (Garbage) is terminal: gender uncertainty must never
        # downgrade it back to NeedsReview.
        if status != "Rejected":
            if gender_max_prob > 0.95:
                final_gender = predicted_gender
            elif not scraper_gender or scraper_gender.lower() == "unknown":
                status = "NeedsReview"
                final_gender = "unknown"
                log.info(
                    f"pid={pid} both model ({gender_max_prob:.2f}) and scraper uncertain about gender, marking NeedsReview"
                )

        # Short transaction: only the final write is committed, never spanning
        # the external work that happened above.
        with conn.cursor() as cur2:
            cur2.execute(
                "UPDATE products SET category = %s, gender = %s, status = %s, img_embedding = %s, txt_embedding = %s, embedded_at = NOW(), retry_count = 0, retry_after = NULL WHERE id = %s",
                [
                    predicted_category,
                    final_gender,
                    status,
                    img_vec_str,
                    txt_vec_str,
                    pid,
                ],
            )
        conn.commit()

    except psycopg2.OperationalError:
        # Best-effort backoff so a transient DB error doesn't leave this product
        # unsnoozed and immediately re-picked/re-worked on the next loop.
        try:
            conn.rollback()
            _snooze(pid, conn)
        except psycopg2.Error:
            pass
        raise
    except psycopg2.Error:
        conn.rollback()
        log.exception(f"Database rejection for product {pid}")
        _snooze(pid, conn)
    except httpx.HTTPError as e:
        log.warning(f"HTTP error fetching image for product {pid}: {e}", exc_info=True)
        _snooze(pid, conn)
    except Exception:
        log.exception(
            "product failed",
            extra={"extra_data": {"type": "product", "id": pid}},
        )
        _snooze(pid, conn)


def start_poller(shutdown_event: threading.Event | MpEvent | None = None) -> None:
    log.info("Poller starting")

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
                      AND deleted_at IS NULL
                      AND status = 'Pending'
                      AND (retry_after IS NULL OR retry_after <= NOW())
                    ORDER BY id ASC
                    LIMIT 1
                    FOR UPDATE SKIP LOCKED
                """)
                row = cur.fetchone()
            # Release the row lock immediately so the slow work in
            # process_product (image fetch + inference) never runs inside an
            # open transaction or while holding the FOR UPDATE lock.
            conn.rollback()

            if row:
                pid = row[0]
                process_product(pid, conn, zmq_sock)
                continue

        except psycopg2.Error as e:
            log.error("DB Error, reconnecting", extra={"extra_data": {"error": str(e)}})
            if event_to_check.wait(1):
                break
            try:
                conn.close()
            except Exception:
                log.warning(
                    "Failed to cleanly close stale DB connection", exc_info=True
                )
            try:
                conn = psycopg2.connect(cast(str, DATABASE_URL))
                conn.autocommit = False
                continue
            except Exception as conn_err:
                log.exception(
                    "Reconnection failed",
                    extra={"extra_data": {"error": str(conn_err)}},
                )
        except Exception:
            log.exception("Unexpected loop error")

        if event_to_check.wait(120):  # poll every 120s if no work
            break

    zmq_sock.setsockopt(zmq.LINGER, 0)
    zmq_sock.close()
    ctx.term()
    log.info("Poller shut down")


if __name__ == "__main__":
    start_poller()
