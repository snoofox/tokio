import asyncio
import re
from collections.abc import AsyncIterator
from urllib.parse import urlparse

import httpx
from tenacity import (
    AsyncRetrying,
    retry,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from scraper.config import get_logger
from scraper.core.s3 import process_images
from scraper.core.extraction import classify_categories
from scraper.db.database import SessionLocal
from scraper.db.models import Product, Store
from scraper.db.schemas import StoreConfig
from scraper.db.sync import mark_done

logger = get_logger(__name__)

_image_sem = asyncio.Semaphore(10)


@retry(
    stop=stop_after_attempt(4),
    wait=wait_exponential(min=1, max=10),
    retry=retry_if_exception(
        lambda e: isinstance(e, (httpx.TimeoutException, httpx.HTTPStatusError, httpx.RequestError))
    ),
)
async def fetch_json(client: httpx.AsyncClient, url: str) -> dict:
    logger.debug("fetching_json_url", url=url)
    r = await client.get(url)
    r.raise_for_status()
    logger.debug("fetched_json_url", url=url, status=r.status_code)
    return r.json()


def get_store_config(domain: str) -> StoreConfig | None:
    db = SessionLocal()
    try:
        store = db.query(Store).filter(Store.domain == domain).first()
        if store and hasattr(store, "config") and isinstance(store.config, dict):
            return StoreConfig(**store.config)  # type: ignore
        logger.warning("store_config_not_found", domain=domain)
        return None
    finally:
        db.close()


def _ngrams(words: list[str], n: int):
    return (" ".join(words[i : i + n]) for i in range(len(words) - n + 1))


def _tokenize(text: str) -> set[str]:
    # Replace non-alphanumeric (except space) with space to handle Women's, men-shirt, etc.
    cleaned = re.sub(r"[^a-zA-Z0-9\s]", " ", text)
    words = cleaned.split()
    unigrams = set(words)
    bigrams = set(_ngrams(words, 2))
    trigrams = set(_ngrams(words, 3))
    return unigrams | bigrams | trigrams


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
        "her",
        "she",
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
        "him",
        "his",
    },
}

FABRIC_TERMS = {
    "cotton",
    "cambric",
    "poplin",
    "voile",
    "muslin",
    "calico",
    "percale",
    "lawn",
    "silk",
    "mulberry",
    "tussar",
    "tussah",
    "dupioni",
    "charmeuse",
    "habotai",
    "noil",
    "linen",
    "flax",
    "chambray",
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
    "polyester",
    "microfiber",
    "microfibre",
    "nylon",
    "lycra",
    "spandex",
    "elastane",
    "rayon",
    "viscose",
    "modal",
    "lyocell",
    "tencel",
    "bamboo",
    "chiffon",
    "georgette",
    "crepe",
    "velvet",
    "velour",
    "velveteen",
    "denim",
    "leather",
    "suede",
    "nubuck",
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
    "khadi",
    "khaddar",
    "terry",
    "terrycloth",
    "canvas",
}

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
    "plus",
    "curvy",
}


def _get_search_text(product: dict) -> str:
    tags = product.get("tags", [])
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(",")]
    body = re.sub(r"<[^>]+>", "", product.get("body_html") or "")
    return " ".join([*tags, product.get("title", ""), body]).lower()


def _extract_gender(tokens: set[str]) -> str:
    has = {g for g, terms in GENDER_TAGS.items() if terms & tokens}
    return has.pop() if len(has) == 1 else "unisex"


def _extract_fabric(tokens: set[str]) -> str | None:
    return next((t for t in FABRIC_TERMS if t in tokens), None)


def _extract_fit(tokens: set[str]) -> str | None:
    return next((t for t in FIT_TERMS if t in tokens), None)


def _variant_color(
    variant: dict, product_options: list, cfg: StoreConfig | None
) -> str | None:
    if cfg and cfg.color_option:
        return variant.get(cfg.color_option)
    for opt in product_options:
        if opt["name"].lower() == "color":
            return variant.get(f"option{opt['position']}")
    return None


def _variant_images(product: dict, variant: dict) -> list[str] | None:
    fi = variant.get("featured_image")
    fi_src = fi["src"] if fi and "src" in fi else None
    vid = variant["id"]
    imgs = product.get("images", [])

    # check if any image is scoped to a specific variant on this product
    any_scoped = any(img.get("variant_ids") for img in imgs)

    if any_scoped:
        # filtering is meaningful — only take images that belong to this variant
        relevant = [
            img["src"]
            for img in imgs
            if not img.get("variant_ids") or vid in img["variant_ids"]
        ]
    else:
        # no tagging at all — all images belong to the product, take everything
        relevant = [img["src"] for img in imgs]

    if not relevant and not fi_src:
        return None

    if fi_src:
        return [fi_src, *[src for src in relevant if src != fi_src]]
    return relevant


def process_products(
    products_json: dict, cfg: StoreConfig | None, domain: str
) -> list[dict]:
    products = products_json.get("products", [])
    currency = cfg.currency if cfg else None
    skipped = 0

    valid_items = []
    titles_to_classify = []

    for product in products:
        variants = product.get("variants", [])
        if not variants:
            skipped += 1
            continue

        # group by color; products with no color option are keyed to None
        by_color: dict[str | None, list[dict]] = {}
        for v in variants:
            color = _variant_color(v, product.get("options", []), cfg)
            by_color.setdefault(color, []).append(v)
            
        product_variants_out = []
        for color, cvariants in by_color.items():
            v = cvariants[0]
            price = v.get("price")
            cap = v.get("compare_at_price")
            imgs = _variant_images(product, v)

            if imgs is None:
                logger.debug(
                    "skipping_variant_no_image",
                    shopify_id=str(product["id"]),
                    color=color,
                )
                skipped += 1
                continue

            color_slug = color.lower().replace(" ", "-") if color else "default"
            product_id = f"shopify:{domain}:{product['id']}:{color_slug}"
            
            product_variants_out.append({
                "id": product_id,
                "color": color,
                "price": float(price) if price else 0.0,
                "compare_at_price": float(cap) if cap else None,
                "available": v.get("available", False),
                "images": imgs,
            })
            
        if product_variants_out:
            valid_items.append((product, product_variants_out))
            titles_to_classify.append(product["title"])

    if not valid_items:
        return []

    categories = classify_categories(titles_to_classify)
    out = []

    for (product, variants_out), cat in zip(valid_items, categories):
        tokens = _tokenize(_get_search_text(product))
        gender = _extract_gender(tokens)
        fabric = _extract_fabric(tokens)
        fit = _extract_fit(tokens)

        handle = product["handle"]
        tags = product.get("tags", [])
        if isinstance(tags, str):
            tags = [t.strip() for t in tags.split(",") if t.strip()]

        base = {
            "url": f"https://{domain}/products/{handle}",
            "title": product["title"],
            "brand": product.get("vendor"),
            "category": cat,
            "desc": product.get("body_html"),
            "tags": tags,
            "gender": gender,
            "fabric": fabric,
            "fit": fit,
            "currency": currency,
        }

        for v_out in variants_out:
            out.append({**base, **v_out})

    logger.debug("processed_products", count=len(out), skipped=skipped)
    return out


async def fetch_products(client: httpx.AsyncClient, url: str) -> AsyncIterator[dict]:
    base = url if "limit=" in url else f"{url}?limit=250"
    page = 1
    while True:
        r: httpx.Response | None = None
        async for attempt in AsyncRetrying(
            stop=stop_after_attempt(4),
            wait=wait_exponential(min=1, max=10),
            retry=retry_if_exception(
                lambda e: isinstance(e, (httpx.HTTPStatusError, httpx.RequestError))
            ),
        ):
            with attempt:
                r = await client.get(f"{base}&page={page}")
                r.raise_for_status()
        assert r is not None
        body = r.json()
        if not body.get("products"):
            break
        yield body
        page += 1


async def crawl(urls: list[str]):
    async with httpx.AsyncClient(
        timeout=10,
        follow_redirects=True,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; TokioBot/1.0; +https://trytokio.in)"
        },
    ) as client:
        for url in urls:
            if not url.endswith("products.json"):
                continue
            logger.info("crawling_url", url=url)
            try:
                domain = urlparse(url).netloc
                store_id = None

                db = SessionLocal()
                try:
                    store = db.query(Store).filter(Store.domain == domain).first()
                    if store is None:
                        logger.warning("store_not_found_skipping", domain=domain)
                        continue
                    if store.config is None:
                        logger.warning("store_config_missing_skipping", domain=domain)
                        continue
                    cfg = StoreConfig.model_validate(store.config)
                    store_id = store.id
                finally:
                    db.close()

                try:
                    async for products_json in fetch_products(client, url):
                        products = process_products(products_json, cfg, domain)

                        async def _upload(p):
                            async with _image_sem:
                                if not p.get("images"):
                                    return
                                # Check DB for already-uploaded images and build a
                                # {original_url: s3_url} cache — skip download for those.
                                db = SessionLocal()
                                try:
                                    existing = db.query(Product).filter(Product.id == p["id"]).first()
                                    if existing and existing.original_images and existing.images:
                                        cache = dict(zip(existing.original_images, existing.images))
                                    else:
                                        cache = {}
                                finally:
                                    db.close()
                                new_imgs, og_imgs = await process_images(
                                    client, p["images"], p["id"], cache
                                )
                                p["images"] = new_imgs
                                p["original_images"] = og_imgs

                        await asyncio.gather(*(_upload(p) for p in products))

                        yield products

                    db = SessionLocal()
                    try:
                        mark_done(db, store_id)
                    finally:
                        db.close()
                except Exception as e:
                    if store_id is not None:
                        db = SessionLocal()
                        try:
                            store = db.query(Store).filter(Store.id == store_id).first()
                            if store:
                                store.status = 'active'
                                db.commit()
                        finally:
                            db.close()
                    raise e
            except Exception as e:
                logger.error("crawl_error", url=url, error=str(e), exc_info=True)
