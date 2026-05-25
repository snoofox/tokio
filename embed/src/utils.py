import random
import time
from typing import Any, cast

import numpy as np
import requests
from config import (
    IMAGE_PROXIES,
    PRODUCT_COLL,
    QD_API_KEY,
    QD_HTTPS,
    QD_PORT,
    QD_URL,
    USER_COLL,
    setup_logger,
)
from PIL import Image
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PayloadSchemaType, VectorParams

log = setup_logger(__name__)

qd = QdrantClient(
    host=QD_URL,
    port=int(QD_PORT) if QD_PORT else 6334,
    https=True if QD_HTTPS == "true" else False,
    api_key=QD_API_KEY,
    prefer_grpc=True,
)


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
        except Exception as e:
            msg = str(e).lower()
            if not ("not found" in msg and "doesn't exist" in msg):
                raise
            qd.create_collection(collection_name=name, **cfg)
            log.info(f"created collection: {name}")
            if name == PRODUCT_COLL:
                for field, typ in [
                    ("currency", PayloadSchemaType.KEYWORD),
                    ("gender", PayloadSchemaType.KEYWORD),
                    ("category", PayloadSchemaType.KEYWORD),
                ]:
                    qd.create_payload_index(name, field, typ)
                log.info(f"created payload indexes: {name}")


def get_image(url: str) -> Image.Image:
    target_url = url
    if IMAGE_PROXIES:
        proxy = random.choice(IMAGE_PROXIES)
        target_url = f"{proxy}{url}"

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Accept-Encoding": "gzip, deflate, br",
        "Connection": "keep-alive",
    }

    resp = requests.get(target_url, headers=headers, timeout=10, stream=True)
    resp.raise_for_status()
    img = Image.open(cast(Any, resp.raw))
    time.sleep(random.uniform(0.5, 1.5))
    return img.convert("RGB")


def _norm(v: np.ndarray) -> list[float]:
    return (v / np.linalg.norm(v)).tolist()
