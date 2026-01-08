import json
import logging
import os
import time
from pathlib import Path
from typing import Any, List, Optional, Tuple, cast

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
PRODUCT_COLL = "products"
USER_COLL = "users"
TEXT_MODEL = "all-MiniLM-L6-v2"
IMAGE_MODEL = "clip-ViT-B-32"
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
FAILED_LOG = Path("failed.json")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler()],
)
log = logging.getLogger(__name__)

r: redis.Redis = redis.Redis(decode_responses=True)
qd = QdrantClient("localhost", port=6333)
txt_model = SentenceTransformer(TEXT_MODEL, device=DEVICE)
img_model = SentenceTransformer(IMAGE_MODEL, device=DEVICE)


def ensure_collections():
    for coll, size in [(PRODUCT_COLL, 896), (USER_COLL, 896)]:
        try:
            qd.get_collection(coll)
            log.info(f"collection {coll} exists")
        except Exception:
            qd.create_collection(
                collection_name=coll,
                vectors_config=VectorParams(size=size, distance=Distance.COSINE),
            )
            log.info(f"created collection {coll}")


def log_fail(id_val: int, reason: str, typ: str = "product"):
    fails: List[dict] = []
    if FAILED_LOG.exists():
        fails = json.loads(FAILED_LOG.read_text())
    fails.append({"type": typ, "id": id_val, "reason": reason})
    FAILED_LOG.write_text(json.dumps(fails, indent=2))
    log.error(f"{typ} id={id_val} failed: {reason}")


def get_image(url: str) -> Image.Image:
    resp = requests.get(url, timeout=10, stream=True)
    resp.raise_for_status()
    img = Image.open(resp.raw)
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
        log.info(f"pid={pid} downloading {url[:60]}...")
        img = get_image(url)
        log.info(f"pid={pid} encoding size={img.size}")
        vec = vectorize(title, img)
        log.info(f"pid={pid} vector len={len(vec)}")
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
    weights = {
        "like": 1.0,
        "comment": 1.5,
        "view": 0.1,
        "dislike": -0.5
    }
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
        points = qd.retrieve(
            collection_name=PRODUCT_COLL,
            ids=pids,
            with_vectors=True
        )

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
            total_weight += abs(w) # Use absolute weight for normalization base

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
        log.info(f"embedded uid={uid} from {len(weighted_vecs)} interactions (limit 50)")
    except Exception as e:
        msg = str(e).lower()
        if "connection" in msg or "http error" in msg or "closed" in msg:
            raise e
        log_fail(uid, str(e), "user")


def main():
    log.info(f"starting on {DEVICE}")
    ensure_collections()

    # Libsql is a C-extension, linters often miss the members.
    conn = libsql.connect(TURSO_URL, auth_token=TURSO_TOKEN) # type: ignore[attr-defined]

    while True:
        result: Optional[Tuple[str, str]] = r.brpop( # type: ignore[assignment]
            [USER_PREF_QUEUE, PRODUCT_QUEUE],
            timeout=5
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
                log.error(f"DB Error: {e}, reconnecting...")
                time.sleep(1)
                try:
                    conn = libsql.connect(TURSO_URL, auth_token=TURSO_TOKEN) # type: ignore[attr-defined]
                except Exception as conn_err:
                    log.error(f"Reconnection failed: {conn_err}")


if __name__ == "__main__":
    main()
