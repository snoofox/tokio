import re
from typing import Any, cast

from transformers import AutoTokenizer, pipeline

from scraper.config import get_logger
from scraper.db.schemas import StoreConfig

logger = get_logger(__name__)

# ── category classifier ──────────────────────────────────────────────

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


# ── token helpers ─────────────────────────────────────────────────────


def _ngrams(words: list[str], n: int):
    return (" ".join(words[i : i + n]) for i in range(len(words) - n + 1))


def _tokenize(text: str) -> set[str]:
    cleaned = re.sub(r"[^a-zA-Z0-9\s]", " ", text)
    words = cleaned.split()
    unigrams = set(words)
    bigrams = set(_ngrams(words, 2))
    trigrams = set(_ngrams(words, 3))
    return unigrams | bigrams | trigrams


def _search_layers(product: dict) -> tuple[str, str, str]:
    tags = product.get("tags", [])
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(",")]
    tag_text = " ".join(tags).lower()
    title = product.get("title", "").lower()
    body = re.sub(r"<[^>]+>", "", product.get("body_html") or "").lower()
    return tag_text, title, body


def _best_hit(hits: set[str]) -> str | None:
    if not hits:
        return None
    ranked = sorted(hits, key=len, reverse=True)
    if len(ranked) == 1 or len(ranked[0]) > len(ranked[1]):
        return ranked[0]
    return None


def _get_search_text(product: dict) -> str:
    tags = product.get("tags", [])
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(",")]
    body = re.sub(r"<[^>]+>", "", product.get("body_html") or "")
    return " ".join([*tags, product.get("title", ""), body]).lower()


# ── gender ────────────────────────────────────────────────────────────

GENDER_TAGS = {
    "women": {
        "women",
        "womens",
        "woman",
        "womenswear",
        "women's",
        "female",
        "feminine",
        "femme",
        "girls",
        "girl",
        "ladies",
        "lady",
    },
    "men": {
        "men",
        "mens",
        "man",
        "menswear",
        "men's",
        "male",
        "masculine",
        "boys",
        "boy",
        "gents",
        "gentleman",
    },
}


def _extract_gender_heuristic(tokens: set[str]) -> str:
    has = {g for g, terms in GENDER_TAGS.items() if terms & tokens}
    return has.pop() if len(has) == 1 else "unisex"


def extract_gender(product: dict, cfg: StoreConfig | None = None) -> str:
    if cfg and cfg.gender_field:
        val = product.get(cfg.gender_field)
        if val:
            return str(val).strip().lower()
    tokens = _tokenize(_get_search_text(product))
    return _extract_gender_heuristic(tokens)


# ── fabric ────────────────────────────────────────────────────────────

FABRIC_TERMS = {
    # cotton family
    "cotton",
    "cambric",
    "poplin",
    "voile",
    "muslin",
    "calico",
    "percale",
    "chambray",
    "kora",
    "mulmul",
    "washed cotton",
    "brushed cotton",
    # cotton blends
    "cotton blend",
    "cotton polyester",
    "cotton spandex",
    "cotton lycra",
    # silk family
    "silk",
    "mulberry",
    "tussar",
    "tussah",
    "dupioni",
    "charmeuse",
    "habotai",
    "noil",
    "silk blend",
    # linen family
    "linen",
    "flax",
    "linen blend",
    # wool family
    "wool",
    "merino",
    "cashmere",
    "kashmir",
    "tweed",
    "flannel",
    "fleece",
    "angora",
    "mohair",
    "alpaca",
    "wool blend",
    # synthetics
    "polyester",
    "microfiber",
    "microfibre",
    "nylon",
    "lycra",
    "spandex",
    "elastane",
    "polyester blend",
    # cellulosic / semi-synthetic
    "rayon",
    "viscose",
    "modal",
    "lyocell",
    "tencel",
    "bamboo",
    "viscose blend",
    "rayon blend",
    # structured weaves
    "chiffon",
    "georgette",
    "crepe",
    "velvet",
    "velour",
    "velveteen",
    "satin",
    "sateen",
    "jacquard",
    "brocade",
    "damask",
    "net",
    "mesh",
    "tulle",
    "organza",
    "organdi",
    "terry",
    "terrycloth",
    "canvas",
    # weave constructions
    "dobby",
    "waffle",
    "ripstop",
    "twill",
    "pique",
    "interlock",
    "ottoman",
    "corduroy",
    # denim family
    "denim",
    "stretch denim",
    "raw denim",
    "washed denim",
    "acid wash",
    # leather family
    "leather",
    "suede",
    "nubuck",
    # Indian-specific
    "khadi",
    "khaddar",
    "ikat",
    "chanderi",
    "bandhani",
}

_FABRIC_TAG_ONLY = {
    "net",
    "mesh",
    "lawn",
    "canvas",
    "terry",
    "fleece",
    "crepe",
    "twill",
    "mul",
    "madras",
    "oxford",
}

_FABRIC_ANCHOR = re.compile(
    r"(?:fabric|material|made (?:of|from)|crafted from|composition)[^.]{0,40}"
)
_BLEND_RE = re.compile(r"(\d+)\s*%\s*([a-z]+)")


def _extract_blend(body: str) -> str | None:
    matches = _BLEND_RE.findall(body)
    if not matches:
        return None
    ranked = sorted(matches, key=lambda x: int(x[0]), reverse=True)
    for pct, word in ranked:
        if word in FABRIC_TERMS:
            return word if int(pct) >= 80 else f"{word} blend"
    return None


def _extract_fabric_heuristic(product: dict) -> str | None:
    tag_text, title, body = _search_layers(product)

    hit = _best_hit((FABRIC_TERMS | _FABRIC_TAG_ONLY) & _tokenize(tag_text))
    if hit:
        return hit

    safe = FABRIC_TERMS - _FABRIC_TAG_ONLY
    hit = _best_hit(safe & _tokenize(title))
    if hit:
        return hit

    hit = _extract_blend(body)
    if hit:
        return hit

    anchored = " ".join(_FABRIC_ANCHOR.findall(body))
    if anchored:
        return _best_hit(safe & _tokenize(anchored))

    return None


def extract_fabric(product: dict, cfg: StoreConfig | None = None) -> str | None:
    if cfg and cfg.fabric_field:
        val = product.get(cfg.fabric_field)
        if val:
            return str(val).strip().lower()
    return _extract_fabric_heuristic(product)


# ── fit ───────────────────────────────────────────────────────────────

FIT_TERMS = {
    "regular",
    "slim",
    "skinny",
    "fitted",
    "tapered",
    "bodycon",
    "form fitting",
    "body hugging",
    "loose",
    "flowy",
    "boxy",
    "relaxed",
    "oversized",
    "baggy",
    "roomy",
    "longline",
    "drop shoulder",
    "tailored",
    "structured",
    "athletic",
    "compression",
    "straight",
    "cropped",
    "wide leg",
    "palazzo",
    "flared",
    "bootcut",
    "bell bottom",
    "curvy",
    "modern fit",
    "comfort fit",
    "easy fit",
    "classic fit",
    "regular slim",
    "muscle fit",
    "super slim",
    "ultra slim",
    "plus size",
}

_FIT_TAG_ONLY = {"straight", "loose", "flowy", "structured", "cropped"}

_FIT_ANCHOR = re.compile(r"(?:fit|fitting|cut|silhouette|style)[^.]{0,30}")


def _extract_fit_heuristic(product: dict) -> str | None:
    tag_text, title, body = _search_layers(product)

    hit = _best_hit((FIT_TERMS | _FIT_TAG_ONLY) & _tokenize(tag_text))
    if hit:
        return hit

    safe = FIT_TERMS - _FIT_TAG_ONLY
    hit = _best_hit(safe & _tokenize(title))
    if hit:
        return hit

    anchored = " ".join(_FIT_ANCHOR.findall(body))
    if anchored:
        return _best_hit(safe & _tokenize(anchored))

    return None


def extract_fit(product: dict, cfg: StoreConfig | None = None) -> str | None:
    if cfg and cfg.fit_field:
        val = product.get(cfg.fit_field)
        if val:
            return str(val).strip().lower()
    return _extract_fit_heuristic(product)
