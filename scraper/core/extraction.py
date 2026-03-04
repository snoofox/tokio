from transformers import pipeline

from scraper.config import get_logger

logger = get_logger(__name__)

CATEGORIES = [
    "Tops",
    "Bottoms",
    "Dresses",
    "Outerwear",
    "Footwear",
    "Bags",
    "Jewellery",
    "Ethnicwear",
    "Activewear",
    "Innerwear",
    "Headwear",
]

# Load the zero-shot classification pipeline
# Using valhalla/distilbart-mnli-12-1 for efficient CPU/GPU inference
logger.info("loading_classifier", model="valhalla/distilbart-mnli-12-1")
classifier = pipeline("zero-shot-classification", model="valhalla/distilbart-mnli-12-1")


def classify_category(title: str, product_type: str = "") -> str:
    """
    Classifies a product into one of the predefined categories based on title and type.
    """
    text = f"{title} {product_type}".strip()

    result = classifier(text, candidate_labels=CATEGORIES)
    category = result["labels"][0]

    logger.debug(
        "classified_product", text=text, category=category, score=result["scores"][0]
    )
    return category
