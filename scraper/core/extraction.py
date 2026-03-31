from typing import Any, cast

from transformers import AutoTokenizer, pipeline

from scraper.config import get_logger

logger = get_logger(__name__)
MODEL = "roaringguts/DistilBERT"

logger.info("loading_classifier", model=MODEL)
tok = AutoTokenizer.from_pretrained(MODEL)
tok.model_input_names = [k for k in tok.model_input_names if k != "token_type_ids"]
clf = pipeline("text-classification", model=MODEL, tokenizer=tok, truncation=True)


def classify_categories(titles: list[str]) -> list[str]:
    results = clf(titles)  # type: ignore[arg-type]
    return [cast(dict[str, Any], r)["label"] for r in results]  # type: ignore[arg-type]


def classify_category(title: str) -> str:
    return classify_categories([title])[0]
