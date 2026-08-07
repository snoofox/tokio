import random
import re
from urllib.parse import unquote
from xml.etree import ElementTree as ET

from curl_cffi import requests as cffi_requests
from curl_cffi.requests.exceptions import HTTPError, RequestException

from scraper.config import PROXIES, get_logger

logger = get_logger(__name__)

_HANDLE = re.compile(r"/products/([^/?#]+)")


def _locs(text: str) -> list[str] | None:
    """All <loc> URLs from a sitemap doc. None when it isn't parseable XML so
    callers can skip reconciliation instead of trusting a garbage/gated page."""
    try:
        root = ET.fromstring(text)
    except ET.ParseError:
        return None
    return [
        e.text.strip()
        for e in root.iter()
        if e.tag.rsplit("}", 1)[-1] == "loc" and e.text
    ]


def _handles(text: str) -> set[str] | None:
    """Product handles in a sitemap doc. None when the doc isn't parseable."""
    locs = _locs(text)
    if locs is None:
        return None
    # Sitemap URLs are escaped; unquote so they match the raw handle we stored
    # from /products.json (e.g. café vs caf%C3%A9).
    return {unquote(m.group(1)) for loc in locs if (m := _HANDLE.search(loc))}


async def discover_alive_handles(domain: str) -> set[str] | None:
    """Live product handles from the store sitemap — the single source of truth
    for what's on the site (the paginated /products.json crawl is capped and is
    never used for dead-product detection). Returns None when the sitemap can't
    be trusted so callers skip reconciliation rather than falsely delete."""
    try:
        kwargs: dict = {"timeout": 15, "allow_redirects": True, "impersonate": "chrome"}
        if PROXIES:
            proxy = random.choice(PROXIES)
            kwargs["proxies"] = {"http": proxy, "https": proxy}

        async with cffi_requests.AsyncSession(**kwargs) as client:
            r = await client.get(f"https://{domain}/sitemap.xml")
            r.raise_for_status()

            handles = _handles(r.text)
            if handles is None:
                raise ValueError("unparseable sitemap.xml")
            for loc in _locs(r.text) or []:
                if "sitemap_products" not in loc:
                    continue
                rr = await client.get(loc)
                rr.raise_for_status()
                child = _handles(rr.text)
                if child is None or not child:
                    raise ValueError(f"unparseable/empty product sitemap: {loc}")
                # An empty child would drop those products on the floor and
                # falsely delete them, so treat an unparseable/empty child as a
                # failure of the whole discovery rather than partial data.
                handles |= child

        # An empty handle set means we couldn't trust the sitemap (unparseable,
        # gated, or an index whose children all came up empty). Never reconcile
        # against an empty "source of truth" — that would delete every product.
        if not handles:
            logger.warning("sitemap_discovery_empty", domain=domain)
            return None

        logger.info("sitemap_discovered", domain=domain, products=len(handles))
        return handles
    except (HTTPError, RequestException, ValueError) as e:
        logger.warning("sitemap_discovery_failed", domain=domain, error=str(e))
        return None
