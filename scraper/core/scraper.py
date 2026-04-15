from collections.abc import AsyncIterator
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import httpx
from tenacity import (
    AsyncRetrying,
    retry,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from scraper.config import get_logger
from scraper.core.cat_map import CAT_MAP
from scraper.core.extraction import (
    classify_categories,
    extract_fabric,
    extract_fit,
    extract_gender,
)
from scraper.db.database import SessionLocal
from scraper.db.models import Store
from scraper.db.schemas import StoreConfig
from scraper.db.sync import mark_done

logger = get_logger(__name__)

_robots_cache: dict[str, RobotFileParser | None] = {}
USER_AGENT = "TokioBot/1.0"


async def _get_robots(client: httpx.AsyncClient, domain: str) -> RobotFileParser | None:
    if domain in _robots_cache:
        return _robots_cache[domain]
    rp = RobotFileParser()
    url = f"https://{domain}/robots.txt"
    try:
        r = await client.get(url)
        r.raise_for_status()
        rp.parse(r.text.splitlines())
    except Exception:
        rp = None
    _robots_cache[domain] = rp
    return rp


@retry(
    stop=stop_after_attempt(4),
    wait=wait_exponential(min=1, max=10),
    retry=retry_if_exception(
        lambda e: isinstance(
            e, (httpx.TimeoutException, httpx.HTTPStatusError, httpx.RequestError)
        )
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

    any_scoped = any(img.get("variant_ids") for img in imgs)

    if any_scoped:
        relevant = [
            img["src"]
            for img in imgs
            if not img.get("variant_ids") or vid in img["variant_ids"]
        ]
    else:
        relevant = [img["src"] for img in imgs]

    if not relevant and not fi_src:
        return None

    if fi_src:
        return [fi_src, *[src for src in relevant if src != fi_src]]
    return relevant


def process_products(
    products_json: dict,
    cfg: StoreConfig | None,
    domain: str,
    existing: dict | None = None,
) -> list[dict]:
    products = products_json.get("products", [])
    currency = cfg.currency if cfg else None
    swap = cfg.swap_vendor_title if cfg else False
    use_map = cfg and cfg.category_field
    skipped = 0

    valid_items = []
    new_product_indices = []

    for product in products:
        if swap:
            orig_title = product.get("title")
            product["title"] = product.get("vendor") or orig_title
            product["vendor"] = orig_title

        variants = product.get("variants", [])
        if not variants:
            skipped += 1
            continue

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

            product_variants_out.append(
                {
                    "id": product_id,
                    "color": color,
                    "price": float(price) if price else 0.0,
                    "compare_at_price": float(cap) if cap else None,
                    "available": v.get("available", False),
                    "images": imgs,
                }
            )

        if product_variants_out:
            is_new = existing is None or not any(
                v["id"] in existing for v in product_variants_out
            )
            if is_new:
                new_product_indices.append(len(valid_items))
            valid_items.append((product, product_variants_out))

    if not valid_items:
        return []

    map_indices = []
    for i in new_product_indices:
        if use_map and cfg:
            product = valid_items[i][0]  # fixed: was stale loop variable
            raw = product.get(cfg.category_field)
            if raw not in CAT_MAP:
                map_indices.append(i)
        else:
            map_indices.append(i)

    titles_to_classify = [valid_items[i][0]["title"] for i in map_indices]
    ml_cats = classify_categories(titles_to_classify) if titles_to_classify else []

    out = []
    ml_idx = 0

    for idx, (product, variants_out) in enumerate(valid_items):
        if idx not in new_product_indices:
            cat = None
        elif use_map and cfg:
            raw = product.get(cfg.category_field)
            cat = CAT_MAP.get(raw)
            if cat is None:
                cat = ml_cats[ml_idx] if ml_idx < len(ml_cats) else None
                ml_idx += 1
        elif ml_idx < len(ml_cats):
            cat = ml_cats[ml_idx]
            ml_idx += 1
        else:
            cat = None

        gender = extract_gender(product, cfg)
        fabric = extract_fabric(product, cfg)
        fit = extract_fit(product, cfg)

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


async def crawl(urls: list[str], existing: dict | None = None):
    async with httpx.AsyncClient(
        timeout=10,
        follow_redirects=True,
        headers={
            "User-Agent": f"Mozilla/5.0 (compatible; {USER_AGENT}; +https://trytokio.in)"
        },
    ) as client:
        for url in urls:
            if not url.endswith("products.json"):
                continue
            logger.info("crawling_url", url=url)
            try:
                domain = urlparse(url).netloc
                store_id = None

                rp = await _get_robots(client, domain)
                if rp and not rp.can_fetch(USER_AGENT, url):
                    logger.info("robots_blocked", domain=domain, url=url)
                    continue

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
                        products = process_products(
                            products_json, cfg, domain, existing
                        )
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
                                store.status = "active"
                                db.commit()
                        finally:
                            db.close()
                    raise e
            except Exception as e:
                logger.error("crawl_error", url=url, error=str(e), exc_info=True)
