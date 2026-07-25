from collections.abc import AsyncIterator
from typing import Protocol

from curl_cffi import requests as cffi_requests

from scraper.db.schemas import StoreConfig
from scraper.core.scrapers import shopify


class ScraperModule(Protocol):
    @staticmethod
    def store_url(domain: str) -> str: ...

    @staticmethod
    def crawl(
        client: cffi_requests.AsyncSession,
        url: str,
        cfg: StoreConfig | None,
        domain: str,
    ) -> AsyncIterator[list[dict]]: ...


REGISTRY: dict[str, ScraperModule] = {
    "shopify": shopify,
}
