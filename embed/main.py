import base64
import json
import logging
import os
import queue
import sys
import threading
import time
import uuid
from contextlib import asynccontextmanager
from io import BytesIO
from typing import Any, cast

import numpy as np
import open_clip
import psycopg2
import redis
import requests
import torch
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from PIL import Image
from pydantic import BaseModel
from qdrant_client import QdrantClient
from qdrant_client.http.exceptions import UnexpectedResponse
from qdrant_client.models import Distance, PayloadSchemaType, PointStruct, VectorParams

# Load .env
if os.getenv("APP_ENV") == "dev":
    root_env = os.path.join(os.path.dirname(__file__), "..", ".env")
    if os.path.exists(root_env):
        load_dotenv(root_env)
    else:
        load_dotenv()
else:
    print("Non-dev mode: skipping .env loading")

# --- Configuration ---
PRODUCT_QUEUE: str = "queue"
USER_PREF_QUEUE: str = "user_queue"
DATABASE_URL: str = os.getenv("DATABASE_URL")  # type: ignore
QD_URL: str = os.getenv("QDRANT_URL")  # type: ignore
QD_API_KEY: str = os.getenv("QDRANT_API_KEY")  # type: ignore
QD_PORT: str = os.getenv("QDRANT_PORT")  # type: ignore
QD_HTTPS: str = os.getenv("QDRANT_HTTPS")  # type: ignore
PORT: str = os.getenv("PORT") or "5004"  # type: ignore
REDIS_ADDR: str = os.getenv("REDIS_ADDR")  # type: ignore

if not all([DATABASE_URL, QD_URL, QD_API_KEY, QD_PORT, QD_HTTPS, REDIS_ADDR]):
    print(
        "Error: Missing required environment variables (DATABASE_URL, QDRANT_URL, QDRANT_API_KEY, QDRANT_PORT, QDRANT_HTTPS, REDIS_ADDR)"
    )
    sys.exit(1)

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
r = redis.from_url(REDIS_ADDR, decode_responses=True)
qd = QdrantClient(
    host=QD_URL,
    port=int(QD_PORT),
    https=True if QD_HTTPS == "true" else False,
    api_key=QD_API_KEY,
    prefer_grpc=True,
)

model, _, preprocess = open_clip.create_model_and_transforms(CLIP_MODEL)
model = model.to(DEVICE)
model.eval()
tokenizer: Any = open_clip.get_tokenizer(CLIP_MODEL)
preprocess_fn: Any = preprocess

if DEVICE == "cuda":
    torch.set_num_threads(1)

cuda_lock = threading.Lock()
prio_q: queue.PriorityQueue[tuple[int, int, str, Any]] = queue.PriorityQueue()


class EmbedReq(BaseModel):
    text: str | None = None
    image_url: str | None = None
    base64_image: str | None = None


# --- Functions ---
def ensure_collections() -> None:
    for name, cfg in [
        (
            PRODUCT_COLL,
            {
                "vectors_config": {
                    "img": VectorParams(size=512, distance=Distance.COSINE),
                    "txt": VectorParams(size=512, distance=Distance.COSINE),
                }
            },
        ),
        (
            USER_COLL,
            {"vectors_config": VectorParams(size=512, distance=Distance.COSINE)},
        ),
    ]:
        try:
            qd.get_collection(name)
            log.info(f"collection exists: {name}")
        except UnexpectedResponse as e:
            if e.status_code != 404:
                raise  # network/auth error — don't silently swallow
            qd.create_collection(collection_name=name, **cfg)
            log.info(f"created collection: {name}")
            if name == PRODUCT_COLL:
                for field, typ in [
                    ("available", PayloadSchemaType.BOOL),
                    ("currency", PayloadSchemaType.KEYWORD),
                    ("gender", PayloadSchemaType.KEYWORD),
                    ("category", PayloadSchemaType.KEYWORD),
                    ("price", PayloadSchemaType.FLOAT),
                ]:
                    qd.create_payload_index(name, field, typ)
                log.info(f"created payload indexes: {name}")


def log_fail(id_val: Any, reason: str, typ: str = "product") -> None:
    log.error(
        f"{typ} failed",
        extra={"extra_data": {"type": typ, "id": id_val, "reason": reason}},
    )


def get_image(url: str) -> Image.Image:
    resp = requests.get(url, timeout=10, stream=True)
    resp.raise_for_status()
    img = Image.open(cast(Any, resp.raw))
    return img.convert("RGB")


def vectorize_text(txt: str) -> list[float]:
    with torch.no_grad():
        tok = tokenizer([txt]).to(DEVICE)
        vec = model.encode_text(tok).cpu().numpy()[0]  # type: ignore
        vec = vec / np.linalg.norm(vec)
        if DEVICE == "cuda":
            torch.cuda.synchronize()
    return vec.tolist()


def vectorize_image(img: Image.Image) -> list[float]:
    with torch.no_grad():
        tensor = preprocess_fn(img).unsqueeze(0).to(DEVICE)
        vec = model.encode_image(tensor).cpu().numpy()[0]  # type: ignore
        vec = vec / np.linalg.norm(vec)
        if DEVICE == "cuda":
            torch.cuda.synchronize()
    return vec.tolist()


def vectorize_split(title: str, img: Image.Image) -> tuple[list[float], list[float]]:
    with torch.no_grad():
        txt_tok = tokenizer([title]).to(DEVICE)
        txt_vec = model.encode_text(txt_tok).cpu().numpy()[0]  # type: ignore
        img_tensor = preprocess_fn(img).unsqueeze(0).to(DEVICE)
        img_vec = model.encode_image(img_tensor).cpu().numpy()[0]  # type: ignore
        txt_vec = txt_vec / np.linalg.norm(txt_vec)
        img_vec = img_vec / np.linalg.norm(img_vec)
        if DEVICE == "cuda":
            torch.cuda.synchronize()
    return img_vec.tolist(), txt_vec.tolist()


def process_product(pid: str, conn: Any) -> None:
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT title, images, category, gender, available, currency, price FROM products WHERE id = %s",
                [pid],
            )
            row = cur.fetchone()
            if not row:
                log_fail(pid, "not found in db")
                return

            title, imgs_json, category, gender, available, currency, price = row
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
                return

            url: str = imgs[0]
            img = get_image(url)
            with cuda_lock:
                img_vec, txt_vec = vectorize_split(title, img)

            # Map custom ID to UUID for Qdrant
            qid = str(uuid.uuid5(uuid.NAMESPACE_DNS, pid))

            qd.upsert(
                collection_name=PRODUCT_COLL,
                points=[
                    PointStruct(
                        id=qid,
                        vector={"img": img_vec, "txt": txt_vec},
                        payload={
                            "pid": pid,
                            "category": category,
                            "gender": gender,
                            "available": available,
                            "currency": currency,
                            "price": float(price),
                        },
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
    weights = {"like": 1.0, "review": 1.5, "comment": 1.5, "view": 0.1, "dislike": -0.5}
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT product_id, action
                FROM events
                WHERE user_id = %s
                ORDER BY created_at DESC
                LIMIT 50
                """,
                [uid],
            )
            rows = cur.fetchall()
            if not rows:
                log_fail(uid, "no interactions", "user")
                return

            pids = [row[0] for row in rows]
            actions = [row[1] for row in rows]

            # Map PIDs to Qdrant IDs
            qids = [str(uuid.uuid5(uuid.NAMESPACE_DNS, pid)) for pid in pids]

            points = qd.retrieve(
                collection_name=PRODUCT_COLL, ids=qids, with_vectors=["img"]
            )
            vec_map = {p.id: cast(dict, p.vector)["img"] for p in points if p.vector}
            weighted_vecs: list[np.ndarray[Any, Any]] = []
            total_weight = 0.0

            for qid, action in zip(qids, actions):
                vec = vec_map.get(qid)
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
                points=[PointStruct(id=uid, vector=avg_vec.tolist(), payload={})],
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


def consumer_loop() -> None:
    conn = psycopg2.connect(cast(str, DATABASE_URL))
    conn.autocommit = True
    while True:
        timeout = 0 if not prio_q.empty() else 1
        result: tuple[str, str] | None = r.brpop(
            [USER_PREF_QUEUE, PRODUCT_QUEUE], timeout=timeout
        )  # type: ignore
        if result:
            q_name, val = result
            p = 2 if q_name == USER_PREF_QUEUE else 3
            try:
                # uid is int, pid is string
                id_v = int(val) if q_name == USER_PREF_QUEUE else val
                prio_q.put((p, int(time.time()), q_name, id_v))
            except:
                prio_q.put((p, int(time.time()), q_name, val))

        try:
            prio, _ts, typ, id_val = prio_q.get(timeout=1)
        except queue.Empty:
            continue

        while True:
            try:
                if typ == USER_PREF_QUEUE:
                    process_user_pref(id_val, conn)
                else:
                    process_product(id_val, conn)
                break
            except Exception as e:
                log.error(
                    "DB Error, reconnecting", extra={"extra_data": {"error": str(e)}}
                )
                time.sleep(1)
                try:
                    conn = psycopg2.connect(DATABASE_URL)
                    conn.autocommit = True
                except Exception as conn_err:
                    log.error(
                        "Reconnection failed",
                        extra={"extra_data": {"error": str(conn_err)}},
                    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info(f"starting on {DEVICE}")
    ensure_collections()
    t = threading.Thread(target=consumer_loop, daemon=True)
    t.start()
    yield


app = FastAPI(lifespan=lifespan)


@app.post("/embed")
def embed(req: EmbedReq) -> dict[str, list[float] | None]:
    if not req.text and not req.image_url and not req.base64_image:
        raise HTTPException(400, "text, image_url, or base64_image required")
    if sum([bool(req.text), bool(req.image_url), bool(req.base64_image)]) > 1:
        raise HTTPException(400, "only one of text, image_url, or base64_image allowed")

    try:
        if req.text:
            if not cuda_lock.acquire(timeout=10):
                raise HTTPException(503, "inference busy")
            try:
                vec = vectorize_text(req.text)
            finally:
                cuda_lock.release()
            return {"text": vec, "image": None}
        elif req.base64_image:
            img_data = base64.b64decode(req.base64_image)
            img = Image.open(BytesIO(img_data)).convert("RGB")
            if not cuda_lock.acquire(timeout=10):
                raise HTTPException(503, "inference busy")
            try:
                vec = vectorize_image(img)
            finally:
                cuda_lock.release()
            return {"text": None, "image": vec}
        else:
            img = get_image(req.image_url)  # type: ignore
            if not cuda_lock.acquire(timeout=10):
                raise HTTPException(503, "inference busy")
            try:
                vec = vectorize_image(img)
            finally:
                cuda_lock.release()
            return {"text": None, "image": vec}
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"embed failed: {e}")
        raise HTTPException(500, str(e))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(cast(str, PORT)))
