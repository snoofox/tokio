import json
import logging
import os
import sys
import time
from typing import Any, IO, List, Optional, Tuple, cast

import libsql
import numpy as np
import redis
import requests
import torch
from dotenv import load_dotenv
from PIL import Image
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PointStruct, VectorParams
from sentence_transformers import SentenceTransformer

load_dotenv()

PRODUCT_QUEUE = "queue"
USER_PREF_QUEUE = "user_queue"
TURSO_URL = os.getenv("TURSO_DB", "")
TURSO_TOKEN = os.getenv("TURSO_TOKEN", "")
API_KEY = os.getenv("API_KEY", "")
PRODUCT_COLL = "products"
USER_COLL = "users"
TEXT_MODEL = "all-MiniLM-L6-v2"
IMAGE_MODEL = "clip-ViT-B-32"
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"


class JsonFormatter(logging.Formatter):
    def format(self, record):
        log_record = {
            "level": record.levelname,
            "msg": record.getMessage(),
            "ts": self.formatTime(record, self.datefmt),
        }
        if record.exc_info:
            log_record["exc"] = self.formatException(record.exc_info)
        extra_data = getattr(record, "extra_data", None)
        if extra_data is not None:
            log_record.update(extra_data)
        return json.dumps(log_record)


handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(JsonFormatter())
logging.basicConfig(level=logging.INFO, handlers=[handler])
log = logging.getLogger(__name__)

r: redis.Redis = redis.Redis(decode_responses=True)

qd = QdrantClient(
    host="vectors.trytokio.in",
    grpc_port=443,
    api_key=API_KEY,
    https=True,
    prefer_grpc=True,
)
txt_model = SentenceTransformer(TEXT_MODEL, device=DEVICE)
img_model = SentenceTransformer(IMAGE_MODEL, device=DEVICE)


def ensure_collections():
    for coll, size in [(PRODUCT_COLL, 896), (USER_COLL, 896)]:
        try:
            qd.get_collection(coll)
        except Exception:
            qd.create_collection(
                collection_name=coll,
                vectors_config=VectorParams(size=size, distance=Distance.COSINE),
            )
            log.info(f"created collection {coll}")


def log_fail(id_val: int, reason: str, typ: str = "product"):
    log.error(
        f"{typ} failed",
        extra={"extra_data": {"type": typ, "id": id_val, "reason": reason}},
    )


def get_image(url: str) -> Image.Image:
    resp = requests.get(url, timeout=10, stream=True)
    resp.raise_for_status()
    img = Image.open(cast(IO[bytes], resp.raw))
    return img.convert("RGB")


def vectorize(title: str, img: Image.Image) -> List[float]:
    # The stubs for SentenceTransformer only expect strings, not PIL Images.
    txt_vec = cast(Any, txt_model).encode(title, convert_to_numpy=True)

    img_vec = cast(Any, img_model).encode(
        img,
        convert_to_numpy=True,
        convert_to_tensor=False,
        show_progress_bar=False,
        normalize_embeddings=True,
    )

    combined = np.concatenate([img_vec, txt_vec])
    return combined.tolist()


def process_product(pid: int, conn: Any):
    try:
        rs = conn.execute("SELECT title, images FROM products WHERE id = ?", [pid])
        row = rs.fetchone()
        if not row:
            log_fail(pid, "not found in db")
            return
        title, imgs_json = row
        imgs = json.loads(imgs_json) if imgs_json else []
        if isinstance(imgs, str):
            imgs = [imgs]
        if not imgs:
            log_fail(pid, "no images")
            return
        url = imgs[0]
        img = get_image(url)
        vec = vectorize(title, img)
        qd.upsert(
            collection_name=PRODUCT_COLL,
            points=[PointStruct(id=pid, vector=vec, payload={"title": title})],
        )
        log.info(f"embedded pid={pid}")
    except Exception as e:
        msg = str(e).lower()
        if "connection" in msg or "http error" in msg or "closed" in msg:
            raise e
        log_fail(pid, str(e))


def process_user_pref(uid: int, conn: Any):
    weights = {"like": 1.0, "comment": 1.5, "view": 0.1, "dislike": -0.5}
    try:
        # Fetch last 50 events with their actions
        rs = conn.execute(
            """
            SELECT p.id, e.action
            FROM events e
            JOIN products p ON e.product_id = p.id
            WHERE e.user_id = ?
            ORDER BY e.created_at DESC
            LIMIT 50
            """,
            [uid],
        )
        rows = rs.fetchall()
        if not rows:
            log_fail(uid, "no interactions", "user")
            return

        pids = [int(row[0]) for row in rows]
        actions = [row[1] for row in rows]

        # Retrieve existing vectors from Qdrant
        points = qd.retrieve(collection_name=PRODUCT_COLL, ids=pids, with_vectors=True)

        # Map points for quick lookup
        vec_map = {p.id: p.vector for p in points if p.vector}

        weighted_vecs = []
        total_weight = 0.0

        for pid, action in zip(pids, actions):
            vec = vec_map.get(pid)
            if vec is None:
                continue

            w = weights.get(action, 0.0)
            weighted_vecs.append(np.array(vec) * w)
            total_weight += abs(w)  # Use absolute weight for normalization base

        if not weighted_vecs or total_weight == 0:
            log_fail(uid, "no valid weighted vectors", "user")
            return

        # Sum and normalize
        avg_vec = np.sum(weighted_vecs, axis=0) / total_weight

        # Unit normalization (best for Cosine distance)
        norm = np.linalg.norm(avg_vec)
        if norm > 0:
            avg_vec = avg_vec / norm

        qd.upsert(
            collection_name=USER_COLL,
            points=[PointStruct(id=uid, vector=avg_vec.tolist(), payload={})],
        )
        log.info(
            f"embedded uid={uid}",
            extra={"extra_data": {"interactions": len(weighted_vecs)}},
        )
    except Exception as e:
        msg = str(e).lower()
        if "connection" in msg or "http error" in msg or "closed" in msg:
            raise e
        log_fail(uid, str(e), "user")


def main():
    log.info(f"starting on {DEVICE}")
    ensure_collections()

    # Libsql is a C-extension, linters often miss the members.
    conn = libsql.connect(TURSO_URL, auth_token=TURSO_TOKEN)  # type: ignore[attr-defined]

    while True:
        result: Optional[Tuple[str, str]] = r.brpop(  # type: ignore[assignment]
            [USER_PREF_QUEUE, PRODUCT_QUEUE], timeout=5
        )

        if not result:
            continue

        queue, val = result
        while True:
            try:
                if queue == USER_PREF_QUEUE:
                    process_user_pref(int(val), conn)
                else:
                    process_product(int(val), conn)
                break
            except Exception as e:
                log.error(
                    "DB Error, reconnecting", extra={"extra_data": {"error": str(e)}}
                )
                time.sleep(1)
                try:
                    conn = libsql.connect(TURSO_URL, auth_token=TURSO_TOKEN)  # type: ignore[attr-defined]
                except Exception as conn_err:
                    log.error(
                        "Reconnection failed",
                        extra={"extra_data": {"error": str(conn_err)}},
                    )


if __name__ == "__main__":
    main()
