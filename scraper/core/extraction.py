from typing import Any, cast

from transformers import AutoTokenizer, pipeline

from scraper.config import get_logger

logger = get_logger(__name__)
MODEL = "roaringguts/DistilBERT"

logger.info("loading_classifier", model=MODEL)
tok = AutoTokenizer.from_pretrained(MODEL)
tok.model_input_names = [k for k in tok.model_input_names if k != "token_type_ids"]
clf = pipeline("text-classification", model=MODEL, tokenizer=tok)


def classify_category(title: str) -> str:
    result = cast(dict[str, Any], clf(title)[0])  # type: ignore[index]
    label: str = result["label"]
    logger.debug(
        "classified_product", text=title, category=label, score=result["score"]
    )
    return label
