import json
import re
from pathlib import Path

import numpy as np
import onnxruntime as ort
from huggingface_hub import hf_hub_download
from tokenizers import Tokenizer

from scraper.config import get_logger
from scraper.db.schemas import StoreConfig

logger = get_logger(__name__)

# ── category classifier ──────────────────────────────────────────────

MODEL = "kash620/fashion-classifier"
CACHE_DIR = Path(__file__).parent.parent / ".model_cache"
CACHE_DIR.mkdir(exist_ok=True)

logger.info("loading_classifier", model=MODEL)

model_path = hf_hub_download(MODEL, "model.onnx", cache_dir=str(CACHE_DIR))
tokenizer_path = hf_hub_download(MODEL, "tokenizer.json", cache_dir=str(CACHE_DIR))
config_path = hf_hub_download(MODEL, "config.json", cache_dir=str(CACHE_DIR))

with open(config_path) as f:
    cfg = json.load(f)
    id2label = {int(k): v for k, v in cfg["id2label"].items()}

session = ort.InferenceSession(model_path, providers=["CPUExecutionProvider"])
tokenizer = Tokenizer.from_file(tokenizer_path)
tokenizer.enable_truncation(max_length=512)
tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")


def classify_categories(titles: list[str]) -> list[str]:
    encodings = tokenizer.encode_batch(titles)
    input_ids = np.array([e.ids for e in encodings], dtype=np.int64)
    attention_mask = np.array([e.attention_mask for e in encodings], dtype=np.int64)

    outputs = session.run(None, {"input_ids": input_ids, "attention_mask": attention_mask})
    logits = outputs[0]
    preds = np.argmax(logits, axis=1)
    return [id2label[int(p)] for p in preds]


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
    "female": {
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
    "male": {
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


def _extract_gender_heuristic(tokens: set[str], default: str | None = None) -> str:
    has = {g for g, terms in GENDER_TAGS.items() if terms & tokens}
    if len(has) == 1:
        return has.pop()
    return default if default else "other"


def extract_gender(product: dict, cfg: StoreConfig | None = None) -> str:
    if cfg and cfg.gender_field:
        val = product.get(cfg.gender_field)
        if val:
            return str(val).strip().lower()
    tokens = _tokenize(_get_search_text(product))
    return _extract_gender_heuristic(tokens, default=cfg.default_gender if cfg else None)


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

# ambiguous outside tags — city names, common words, generic terms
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

# weave/construction (3) beats blend (2) beats raw fiber (1)
_FABRIC_SPECIFICITY: dict[str, int] = {
    # tier 3 — weave/construction, most specific
    "flannel": 3,
    "denim": 3,
    "corduroy": 3,
    "tweed": 3,
    "chambray": 3,
    "chiffon": 3,
    "georgette": 3,
    "velvet": 3,
    "velour": 3,
    "velveteen": 3,
    "satin": 3,
    "sateen": 3,
    "crepe": 3,
    "jacquard": 3,
    "brocade": 3,
    "damask": 3,
    "poplin": 3,
    "voile": 3,
    "muslin": 3,
    "cambric": 3,
    "percale": 3,
    "lawn": 3,
    "organza": 3,
    "organdi": 3,
    "tulle": 3,
    "dobby": 3,
    "waffle": 3,
    "ripstop": 3,
    "pique": 3,
    "oxford": 3,
    "interlock": 3,
    "ottoman": 3,
    "terry": 3,
    "terrycloth": 3,
    "mulmul": 3,
    "kora": 3,
    "khadi": 3,
    "khaddar": 3,
    "ikat": 3,
    "chanderi": 3,
    "bandhani": 3,
    "twill": 3,
    "net": 3,
    "mesh": 3,
    "canvas": 3,
    "fleece": 3,
    "suede": 3,
    "nubuck": 3,
    # tier 2 — blends and treated fabrics
    "cotton blend": 2,
    "cotton polyester": 2,
    "cotton spandex": 2,
    "cotton lycra": 2,
    "silk blend": 2,
    "linen blend": 2,
    "wool blend": 2,
    "polyester blend": 2,
    "viscose blend": 2,
    "rayon blend": 2,
    "stretch denim": 2,
    "washed denim": 2,
    "raw denim": 2,
    "acid wash": 2,
    "washed cotton": 2,
    "brushed cotton": 2,
    "microfiber": 2,
    "microfibre": 2,
    "lyocell": 2,
    "tencel": 2,
    "modal": 2,
    # tier 1 — raw fiber, least specific
    "cotton": 1,
    "silk": 1,
    "linen": 1,
    "flax": 1,
    "wool": 1,
    "polyester": 1,
    "rayon": 1,
    "viscose": 1,
    "nylon": 1,
    "bamboo": 1,
    "leather": 1,
    "cashmere": 1,
    "kashmir": 1,
    "merino": 1,
    "alpaca": 1,
    "angora": 1,
    "mohair": 1,
    "mulberry": 1,
    "tussar": 1,
    "tussah": 1,
    "dupioni": 1,
    "charmeuse": 1,
    "habotai": 1,
    "noil": 1,
    "elastane": 1,
    "spandex": 1,
    "lycra": 1,
}

_FABRIC_ANCHOR = re.compile(
    r"(?:fabric|material|made (?:of|from)|crafted from|composition)[^.]{0,40}"
)
_BLEND_RE = re.compile(r"(\d+)\s*%\s*([a-z]+)")


def _best_fabric(hits: set[str]) -> str | None:
    if not hits:
        return None
    ranked = sorted(
        hits, key=lambda t: (_FABRIC_SPECIFICITY.get(t, 1), len(t)), reverse=True
    )
    if len(ranked) == 1:
        return ranked[0]
    if (_FABRIC_SPECIFICITY.get(ranked[0], 1), len(ranked[0])) > (
        _FABRIC_SPECIFICITY.get(ranked[1], 1),
        len(ranked[1]),
    ):
        return ranked[0]
    return None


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

    hit = _best_fabric((FABRIC_TERMS | _FABRIC_TAG_ONLY) & _tokenize(tag_text))
    if hit:
        return hit

    safe = FABRIC_TERMS - _FABRIC_TAG_ONLY
    hit = _best_fabric(safe & _tokenize(title))
    if hit:
        return hit

    hit = _extract_blend(body)
    if hit:
        return hit

    anchored = " ".join(_FABRIC_ANCHOR.findall(body))
    if anchored:
        return _best_fabric(safe & _tokenize(anchored))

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
