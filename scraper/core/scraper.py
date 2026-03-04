import re
from typing import AsyncIterator, Optional
from urllib.parse import urlparse

import httpx
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential

from scraper.config import get_logger
from scraper.core.extraction import classify_categories
from scraper.db.database import SessionLocal
from scraper.db.models import Store
from scraper.db.schemas import StoreConfig

logger = get_logger(__name__)


@retry(
    stop=stop_after_attempt(4),
    wait=wait_exponential(min=1, max=10),
    retry=retry_if_exception(
        lambda e: isinstance(e, (httpx.TimeoutException, httpx.HTTPStatusError))
    ),
)
async def fetch_json(client: httpx.AsyncClient, url: str) -> dict:
    logger.debug("fetching_json_url", url=url)
    r = await client.get(url)
    r.raise_for_status()
    logger.debug("fetched_json_url", url=url, status=r.status_code)
    return r.json()


def get_store_config(domain: str) -> Optional[StoreConfig]:
    db = SessionLocal()
    try:
        store = db.query(Store).filter(Store.domain == domain).first()
        if store and hasattr(store, "config") and isinstance(store.config, dict):
            return StoreConfig(**store.config)  # type: ignore
        logger.warning("store_config_not_found", domain=domain)
        return None
    finally:
        db.close()


GENDER_TAGS = {
    "women": {
        "women",
        "womens",
        "woman",
        "female",
        "girls",
        "ladies",
        "lady",
        "feminine",
    },
    "men": {"men", "mens", "man", "male", "boys", "gents", "gentleman", "masculine"},
}

FABRIC_TAGS = {
    "cotton": {"cotton", "cotton blend", "pure cotton", "100% cotton"},
    "silk": {"silk", "pure silk", "mulberry silk"},
    "linen": {"linen", "pure linen", "flax"},
    "wool": {"wool", "merino", "cashmere", "wool blend"},
    "polyester": {"polyester", "polyester blend"},
    "nylon": {"nylon", "nylon blend"},
    "rayon": {"rayon", "viscose", "modal"},
    "chiffon": {"chiffon"},
    "georgette": {"georgette"},
    "crepe": {"crepe"},
    "velvet": {"velvet"},
    "denim": {"denim", "jeans"},
    "leather": {"leather", "faux leather", "pu leather"},
    "satin": {"satin"},
}

FIT_TAGS = {
    "regular": {"regular fit", "regular"},
    "slim": {"slim fit", "slim", "skinny"},
    "loose": {"loose fit", "loose"},
    "relaxed": {"relaxed fit", "relaxed"},
    "oversized": {"oversized fit", "oversized"},
    "tailored": {"tailored fit", "tailored"},
    "athletic": {"athletic fit", "athletic"},
    "plus": {"plus size", "plus"},
}


def _get_search_text(product: dict) -> str:
    tags = product.get("tags", [])
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(",")]
    body = re.sub(r"<[^>]+>", "", product.get("body_html") or "")
    return " ".join([*tags, product.get("title", ""), body]).lower()


def _extract_gender(text: str) -> str:
    has = {g for g, terms in GENDER_TAGS.items() if any(t in text for t in terms)}
    if len(has) == 1:
        return has.pop()
    return "unisex"


def _extract_fabric(text: str) -> str | None:
    for fabric, terms in FABRIC_TAGS.items():
        if any(t in text for t in terms):
            return fabric
    return None


def _extract_fit(text: str) -> str | None:
    for fit, terms in FIT_TAGS.items():
        if any(t in text for t in terms):
            return fit
    return None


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
    titles = [p["title"] for p in products]
    categories = classify_categories(titles)

    currency = cfg.currency if cfg else None
    out = []
    skipped = 0

    for i, product in enumerate(products):
        search_text = _get_search_text(product)
        gender = _extract_gender(search_text)
        fabric = _extract_fabric(search_text)
        fit = _extract_fit(search_text)
        handle = product["handle"]

        base = {
            "shopify_id": str(product["id"]),
            "handle": handle,
            "url": f"https://{domain}/products/{handle}",
            "title": product["title"],
            "brand": product.get("vendor"),
            "category": categories[i],
            "body_html": product.get("body_html"),
            "tags": product.get("tags"),
            "gender": gender,
            "fabric": fabric,
            "fit": fit,
            "currency": currency,
        }

        variants = product.get("variants", [])
        if not variants:
            skipped += 1
            continue

        # group by color; products with no color option are keyed to None
        by_color: dict[str | None, list[dict]] = {}
        for v in variants:
            color = _variant_color(v, product.get("options", []), cfg)
            by_color.setdefault(color, []).append(v)

        for color, cvariants in by_color.items():
            v = cvariants[0]

            price = v.get("price")
            cap = v.get("compare_at_price")
            imgs = _variant_images(product, v)

            if imgs is None:
                logger.debug(
                    "skipping_variant_no_image",
                    shopify_id=base["shopify_id"],
                    color=color,
                )
                skipped += 1
                continue

            out.append(
                {
                    **base,
                    "color": color,
                    "price": float(price) if price else None,
                    "compare_at_price": float(cap) if cap else None,
                    "available": v.get("available", False),
                    "images": imgs,
                }
            )

    logger.debug("processed_products", count=len(out), skipped=skipped)
    return out


@retry(
    stop=stop_after_attempt(4),
    wait=wait_exponential(min=1, max=10),
    retry=retry_if_exception(
        lambda e: isinstance(e, (httpx.TimeoutException, httpx.HTTPStatusError))
    ),
)
async def fetch_products(client: httpx.AsyncClient, url: str) -> AsyncIterator[dict]:
    base = url if "limit=" in url else f"{url}?limit=250"
    page = 1
    while True:
        data = await client.get(f"{base}&page={page}")
        data.raise_for_status()
        body = data.json()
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
                finally:
                    db.close()

                async for page in fetch_products(client, url):
                    yield process_products(page, cfg, domain)
            except Exception as e:
                logger.error("crawl_error", url=url, error=str(e), exc_info=True)
