from typing import Any, cast

from transformers import pipeline

from scraper.config import get_logger

logger = get_logger(__name__)

MODEL = "roaringguts/DistilBERT"

logger.info("loading_classifier", model=MODEL)
clf = pipeline("text-classification", model=MODEL)


def classify_category(title: str) -> str:
    result = cast(dict[str, Any], clf(title)[0])  # type: ignore[index]
    label: str = result["label"]
    logger.debug(
        "classified_product", text=title, category=label, score=result["score"]
    )
    return label
