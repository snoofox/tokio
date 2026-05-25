import json
import logging
import os
import sys

from dotenv import load_dotenv

if os.getenv("APP_ENV") == "dev":
    root_env = os.path.join(os.path.dirname(__file__), "..", "..", ".env")
    if os.path.exists(root_env):
        load_dotenv(root_env)
    else:
        load_dotenv()
else:
    print("Non-dev mode: skipping .env loading")

DATABASE_URL: str = os.getenv("DATABASE_URL")  # type: ignore
QD_URL: str = os.getenv("QDRANT_URL")  # type: ignore
QD_API_KEY: str = os.getenv("QDRANT_API_KEY")  # type: ignore
QD_PORT: str = os.getenv("QDRANT_PORT")  # type: ignore
QD_HTTPS: str = os.getenv("QDRANT_HTTPS")  # type: ignore
PORT: str = os.getenv("PORT") or "5008"  # type: ignore
ONNX_DIR: str = os.getenv("ONNX_DIR") or "."
IMAGE_PROXIES: list[str] = [
    p.strip() for p in os.getenv("IMAGE_PROXIES", "").split(",") if p.strip()
]
ORT_THREADS: int = int(os.getenv("ORT_THREADS") or "4")
INFERENCE_ZMQ_ADDR: str = os.getenv("INFERENCE_ZMQ_ADDR") or "tcp://127.0.0.1:5555"

PRODUCT_COLL: str = "products"
USER_COLL: str = "users"
CLIP_MODEL: str = "hf-hub:Marqo/marqo-fashionCLIP"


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


def setup_logger(name: str) -> logging.Logger:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    logger = logging.getLogger(name)
    logger.setLevel(logging.INFO)
    if not logger.handlers:
        logger.addHandler(handler)
    logger.propagate = False
    return logger
