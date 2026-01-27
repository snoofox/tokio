import json
import logging
import os
import sys
import time
from typing import Any, List, Optional, Tuple, cast

import libsql
import numpy as np
import open_clip
import redis
import requests
import torch
from dotenv import load_dotenv
from PIL import Image
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PointStruct, VectorParams

load_dotenv()

# --- Configuration ---
PRODUCT_QUEUE: str = "queue"
USER_PREF_QUEUE: str = "user_queue"
TURSO_URL: str = os.getenv("TURSO_DB", "")
TURSO_TOKEN: str = os.getenv("TURSO_TOKEN", "")
API_KEY: str = os.getenv("API_KEY", "")
PRODUCT_COLL: str = "products"
USER_COLL: str = "users"
CLIP_MODEL: str = "hf-hub:Marqo/marqo-fashionCLIP"
DEVICE: str = "cuda" if torch.cuda.is_available() else "cpu"


# --- Logging ---
class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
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

# --- Resources ---
r: redis.Redis = redis.Redis(decode_responses=True)

qd = QdrantClient(
    host="vectors.trytokio.in",
    grpc_port=443,
    api_key=API_KEY,
    https=True,
    prefer_grpc=True,
)

model, _, preprocess = open_clip.create_model_and_transforms(CLIP_MODEL)
model = model.to(DEVICE)
tokenizer: Any = open_clip.get_tokenizer(CLIP_MODEL)
preprocess_fn: Any = preprocess


# --- Functions ---
def ensure_collections() -> None:
    for coll in [PRODUCT_COLL, USER_COLL]:
        try:
            qd.get_collection(coll)
        except Exception:
            qd.create_collection(
                collection_name=coll,
                vectors_config={
                    "img": VectorParams(size=512, distance=Distance.COSINE),
                    "txt": VectorParams(size=512, distance=Distance.COSINE),
                },
            )
            log.info(f"created collection {coll}")


def log_fail(id_val: int, reason: str, typ: str = "product") -> None:
    log.error(
        f"{typ} failed",
        extra={"extra_data": {"type": typ, "id": id_val, "reason": reason}},
    )


def get_image(url: str) -> Image.Image:
    resp = requests.get(url, timeout=10, stream=True)
    resp.raise_for_status()
    img = Image.open(cast(Any, resp.raw))
    return img.convert("RGB")


def vectorize_split(title: str, img: Image.Image) -> Tuple[List[float], List[float]]:
    with torch.no_grad():
        txt_tok = tokenizer([title]).to(DEVICE)
        txt_vec = model.encode_text(txt_tok).cpu().numpy()[0]  # type: ignore
        img_tensor = preprocess_fn(img).unsqueeze(0).to(DEVICE)
        img_vec = model.encode_image(img_tensor).cpu().numpy()[0]  # type: ignore
        txt_vec = txt_vec / np.linalg.norm(txt_vec)
        img_vec = img_vec / np.linalg.norm(img_vec)
    return img_vec.tolist(), txt_vec.tolist()


def process_product(pid: int, conn: Any) -> None:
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
        if not imgs or not isinstance(imgs, list):
            log_fail(pid, "no images")
            return

        url: str = imgs[0]
        img = get_image(url)
        img_vec, txt_vec = vectorize_split(title, img)
        qd.upsert(
            collection_name=PRODUCT_COLL,
            points=[
                PointStruct(
                    id=pid,
                    vector={"img": img_vec, "txt": txt_vec},
                    payload={},
                )
            ],
        )
        log.info(f"embedded pid={pid}")
    except Exception as e:
        msg = str(e).lower()
        if any(x in msg for x in ["connection", "http error", "closed"]):
            raise e
        log_fail(pid, str(e))


def process_user_pref(uid: int, conn: Any) -> None:
    weights = {"like": 1.0, "comment": 1.5, "view": 0.1, "dislike": -0.5}
    try:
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
        points = qd.retrieve(
            collection_name=PRODUCT_COLL, ids=pids, with_vectors=["img"]
        )
        vec_map = {p.id: cast(dict, p.vector)["img"] for p in points if p.vector}
        weighted_vecs: List[np.ndarray[Any, Any]] = []
        total_weight = 0.0

        for pid, action in zip(pids, actions):
            vec = vec_map.get(pid)
            if vec is None:
                continue

            w = weights.get(action, 0.0)
            weighted_vecs.append(np.array(vec) * w)
            total_weight += abs(w)

        if not weighted_vecs or total_weight == 0:
            log_fail(uid, "no valid weighted vectors", "user")
            return

        avg_vec = np.sum(weighted_vecs, axis=0) / total_weight
        norm = np.linalg.norm(avg_vec)
        if norm > 0:
            avg_vec = avg_vec / norm

        qd.upsert(
            collection_name=USER_COLL,
            points=[PointStruct(id=uid, vector={"img": avg_vec.tolist()}, payload={})],
        )
        log.info(
            f"embedded uid={uid}",
            extra={"extra_data": {"interactions": len(weighted_vecs)}},
        )
    except Exception as e:
        msg = str(e).lower()
        if any(x in msg for x in ["connection", "http error", "closed"]):
            raise e
        log_fail(uid, str(e), "user")


def main() -> None:
    log.info(f"starting on {DEVICE}")
    ensure_collections()

    conn = libsql.connect(TURSO_URL, auth_token=TURSO_TOKEN)  # type: ignore

    while True:
        result: Optional[Tuple[str, str]] = r.brpop(
            [USER_PREF_QUEUE, PRODUCT_QUEUE], timeout=5
        )  # type: ignore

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
                    "DB Error, reconnecting",
                    extra={"extra_data": {"error": str(e)}},
                )
                time.sleep(1)
                try:
                    conn = libsql.connect(TURSO_URL, auth_token=TURSO_TOKEN)  # type: ignore
                except Exception as conn_err:
                    log.error(
                        "Reconnection failed",
                        extra={"extra_data": {"error": str(conn_err)}},
                    )


if __name__ == "__main__":
    main()
