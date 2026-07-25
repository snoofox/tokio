from collections.abc import AsyncIterator

import httpx
from tenacity import (
    AsyncRetrying,
    RetryCallState,
    retry_if_exception,
    wait_exponential,
)

from scraper.config import get_logger, DEBUG
from scraper.core.extraction import (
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
) -> list[dict]:
    products = products_json.get("products", [])
    currency = cfg.currency if cfg else None
    swap = cfg.swap_vendor_title if cfg else False
    skipped = 0

    valid_items = []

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
            valid_items.append((product, product_variants_out))

    if not valid_items:
        return []

    out: list[dict] = []

    for idx, (product, variants_out) in enumerate(valid_items):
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


async def _fetch_pages(client: httpx.AsyncClient, url: str, domain: str) -> AsyncIterator[dict]:
    sep = "&" if "?" in url else "?"
    base = url if "limit=" in url else f"{url}{sep}limit=250"
    page = 1

    def should_stop(rs: RetryCallState) -> bool:
        if rs.attempt_number >= 10:
            return True
        err = rs.outcome.exception() if rs.outcome else None
        if isinstance(err, httpx.HTTPStatusError) and err.response.status_code == 429:
            return False
        return rs.attempt_number >= 3

    def get_wait(rs: RetryCallState) -> float:
        err = rs.outcome.exception() if rs.outcome else None
        if isinstance(err, httpx.HTTPStatusError) and err.response.status_code == 429:
            v = err.response.headers.get("retry-after")
            extra = {}
            if DEBUG and err.response:
                extra["response_headers"] = dict(err.response.headers)
                extra["response_text"] = err.response.text[:1000]

            if v and v.isdigit():
                secs = float(v)
                logger.warning(
                    "rate_limited",
                    domain=domain,
                    page=page,
                    attempt=rs.attempt_number,
                    retry_after=secs,
                    sleeping=secs,
                    **extra
                )
                return secs
            secs = float(min(2**rs.attempt_number, 60))
            logger.warning(
                "rate_limited",
                domain=domain,
                page=page,
                attempt=rs.attempt_number,
                retry_after=None,
                sleeping=secs,
                **extra
            )
            return secs
        secs = float(wait_exponential(min=1, max=10)(rs))
        logger.warning(
            "request_error_retry",
            domain=domain,
            page=page,
            attempt=rs.attempt_number,
            sleeping=secs,
        )
        return secs

    while True:
        r: httpx.Response | None = None
        logger.debug("fetching_page", domain=domain, page=page)
        async for attempt in AsyncRetrying(
            stop=should_stop,
            wait=get_wait,
            retry=retry_if_exception(
                lambda e: isinstance(e, (httpx.HTTPStatusError, httpx.RequestError))
            ),
            reraise=True,
        ):
            with attempt:
                try:
                    req_url = f"{base}&page={page}"
                    logger.debug(
                        "sending_request",
                        url=req_url,
                        headers=dict(client.headers),
                    )
                    r = await client.get(req_url)
                    logger.debug(
                        "received_response",
                        url=req_url,
                        status=r.status_code,
                        headers=dict(r.headers),
                    )
                    r.raise_for_status()
                except httpx.HTTPStatusError as e:
                    status = e.response.status_code
                    if status in [400, 404] and page > 1:
                        logger.info(
                            "assuming_end_of_products", domain=domain, page=page, status=status
                        )
                        break
                    
                    extra = {}
                    if DEBUG and e.response:
                        extra["response_headers"] = dict(e.response.headers)
                        extra["response_text"] = e.response.text[:1000]

                    logger.warning(
                        "http_error",
                        domain=domain,
                        page=page,
                        status=status,
                        attempt=attempt.retry_state.attempt_number,
                        **extra
                    )
                    raise e
                except httpx.RequestError as e:
                    logger.warning(
                        "request_error",
                        domain=domain,
                        page=page,
                        attempt=attempt.retry_state.attempt_number,
                        error=str(e),
                    )
                    raise

        assert r is not None
        if r.status_code in [400, 404] and page > 1:
            break

        body = r.json()
        if not body.get("products"):
            logger.debug("empty_page", domain=domain, page=page)
            break
        logger.info("page_fetched", domain=domain, page=page, products=len(body["products"]))
        yield body
        page += 1


async def crawl(
    client: httpx.AsyncClient,
    url: str,
    cfg: StoreConfig | None,
    domain: str,
) -> AsyncIterator[list[dict]]:
    async for products_json in _fetch_pages(client, url, domain):
        products = process_products(products_json, cfg, domain)
        yield products
