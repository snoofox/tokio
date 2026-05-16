from collections.abc import AsyncIterator

import httpx
from tenacity import (
    AsyncRetrying,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from scraper.config import get_logger
from scraper.core.cat_map import classify as map_cat
from scraper.core.extraction import (
    classify_categories,
    extract_fabric,
    extract_fit,
    extract_gender,
)
from scraper.db.schemas import StoreConfig

logger = get_logger(__name__)


def store_url(domain: str) -> str:
    return f"https://{domain}/products.json"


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
    cached_cats: dict[str, str | None] | None = None,
) -> tuple[list[dict], dict[str, str | None]]:
    products = products_json.get("products", [])
    currency = cfg.currency if cfg else None
    swap = cfg.swap_vendor_title if cfg else False
    use_map = cfg and cfg.category_field
    skipped = 0

    valid_items = []
    new_product_indices = []
    cats: dict[int, str | None] = {}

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
            cat_found = False
            if cached_cats is not None:
                for v in product_variants_out:
                    if v["id"] in cached_cats:
                        cats[len(valid_items)] = cached_cats[v["id"]]
                        cat_found = True
                        break
            if not cat_found:
                new_product_indices.append(len(valid_items))
            valid_items.append((product, product_variants_out))

    if not valid_items:
        return [], {}

    # map hits
    if use_map and cfg:
        for i in new_product_indices:
            raw = valid_items[i][0].get(cfg.category_field)
            if raw and (cat := map_cat(raw)):
                cats[i] = cat

    # ML for misses
    misses = [i for i in new_product_indices if i not in cats]
    titles = [valid_items[i][0]["title"] for i in misses]
    ml_cats = classify_categories(titles) if titles else []
    for i, cat in zip(misses, ml_cats):
        cats[i] = cat

    out: list[dict] = []

    for idx, (product, variants_out) in enumerate(valid_items):
        cat = cats.get(idx)
        gender = extract_gender(product, cfg)
        fabric = extract_fabric(product, cfg)
        fit = extract_fit(product, cfg)

        handle = product["handle"]
        tags = product.get("tags", [])
        if isinstance(tags, str):
            tags = [t.strip() for t in tags.split(",") if t.strip()]

        base: dict = {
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

    new_cats: dict[str, str | None] = {}
    for i in new_product_indices:
        if i in cats:
            for v in valid_items[i][1]:
                new_cats[v["id"]] = cats[i]

    logger.debug("processed_products", count=len(out), skipped=skipped)
    return out, new_cats


async def _fetch_pages(client: httpx.AsyncClient, url: str) -> AsyncIterator[dict]:
    base = url if "limit=" in url else f"{url}?limit=250"
    page = 1
    while True:
        r: httpx.Response | None = None
        async for attempt in AsyncRetrying(
            stop=stop_after_attempt(2),
            wait=wait_exponential(min=1, max=10),
            retry=retry_if_exception(
                lambda e: isinstance(e, (httpx.HTTPStatusError, httpx.RequestError))
            ),
        ):
            with attempt:
                try:
                    print("page", page)
                    r = await client.get(f"{base}&page={page}")
                    r.raise_for_status()
                except httpx.HTTPStatusError as e:
                    if e.response.status_code in [400, 404] and page > 1:
                        logger.info(
                            "assuming_end_of_products", status=e.response.status_code
                        )
                        break
                    raise e
        assert r is not None
        body = r.json()
        if not body.get("products"):
            break
        yield body
        page += 1


async def crawl(
    client: httpx.AsyncClient,
    url: str,
    cfg: StoreConfig | None,
    domain: str,
    cached_cats: dict[str, str | None] | None = None,
) -> AsyncIterator[tuple[list[dict], dict[str, str | None]]]:
    async for products_json in _fetch_pages(client, url):
        products, new_cats = process_products(products_json, cfg, domain, cached_cats)
        yield products, new_cats
