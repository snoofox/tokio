import numpy as np
from config import (
    PRODUCT_COLL,
    QD_API_KEY,
    QD_HTTPS,
    QD_PORT,
    QD_URL,
    USER_COLL,
    setup_logger,
)
from qdrant_client import QdrantClient
from qdrant_client.http.exceptions import UnexpectedResponse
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
            if qd.collection_exists(name):
                log.info(f"collection exists: {name}")
            else:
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
        except UnexpectedResponse as e:
            if qd.collection_exists(name):
                log.info(f"collection already created by another process: {name}")
            else:
                raise e


def _norm(v: np.ndarray) -> list[float]:
    norm = np.linalg.norm(v)
    if norm == 0:
        return v.tolist()
    return (v / norm).tolist()
