from typing import Any, cast

from transformers import pipeline

from scraper.config import get_logger

logger = get_logger(__name__)

MODEL = "roaringguts/DistilBERT"

logger.info("loading_classifier", model=MODEL)
clf = pipeline("text-classification", model=MODEL)


def classify_category(title: str, product_type: str = "") -> str:
    text = f"{title} {product_type}".strip()
    result = cast(dict[str, Any], clf(text)[0])  # type: ignore[index]
    label: str = result["label"]
    logger.debug("classified_product", text=text, category=label, score=result["score"])
    return label
