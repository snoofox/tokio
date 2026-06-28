from collections.abc import AsyncIterator
from typing import Protocol

import httpx

from scraper.db.schemas import StoreConfig
from scraper.core.scrapers import shopify


class ScraperModule(Protocol):
    @staticmethod
    def store_url(domain: str) -> str: ...

    @staticmethod
    def crawl(
        client: httpx.AsyncClient,
        url: str,
        cfg: StoreConfig | None,
        domain: str,
    ) -> AsyncIterator[list[dict]]: ...


REGISTRY: dict[str, ScraperModule] = {
    "shopify": shopify,
}
