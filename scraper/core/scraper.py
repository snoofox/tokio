from collections.abc import AsyncIterator
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import httpx
from tenacity import (
    retry,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from scraper.config import get_logger
from scraper.core.scrapers import REGISTRY
from scraper.db.database import SessionLocal
from scraper.db.models import Store
from scraper.db.schemas import StoreConfig
from scraper.db.store import mark_done, save_categories

logger = get_logger(__name__)

_robots_cache: dict[str, RobotFileParser | None] = {}
USER_AGENT = "TokioBot/1.0"


async def _get_robots(client: httpx.AsyncClient, domain: str) -> RobotFileParser | None:
    if domain in _robots_cache:
        return _robots_cache[domain]
    rp = RobotFileParser()
    try:
        r = await client.get(f"https://{domain}/robots.txt")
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
    return r.json()


async def crawl(jobs: list[tuple[str, int]]) -> AsyncIterator[list[dict]]:
    async with httpx.AsyncClient(
        timeout=10,
        follow_redirects=True,
        headers={
            "User-Agent": f"Mozilla/5.0 (compatible; {USER_AGENT}; +https://trytokio.in)"
        },
    ) as client:
        for url, store_id in jobs:
            logger.info("crawling_url", url=url)
            try:
                domain = urlparse(url).netloc

                rp = await _get_robots(client, domain)
                if rp and not rp.can_fetch(USER_AGENT, url):
                    logger.info("robots_blocked", domain=domain, url=url)
                    continue

                db = SessionLocal()
                try:
                    store = db.query(Store).filter(Store.id == store_id).first()
                    if store is None:
                        logger.warning("store_not_found_skipping", store_id=store_id)
                        continue
                    if store.config is None:
                        logger.warning("store_config_missing_skipping", store_id=store_id)
                        continue
                    cfg = StoreConfig.model_validate(store.config)
                    scraper_type = store.scraper_type
                finally:
                    db.close()

                scraper = REGISTRY.get(scraper_type)
                if scraper is None:
                    logger.warning(
                        "unknown_scraper_type_skipping",
                        store_id=store_id,
                        scraper_type=scraper_type,
                    )
                    continue

                try:
                    cached_cats: dict[str, str | None] = {}

                    async for batch, new_cats in scraper.crawl(client, url, cfg, domain, cached_cats):
                        if new_cats:
                            db = SessionLocal()
                            try:
                                save_categories(db, new_cats)
                            finally:
                                db.close()
                        cached_cats.update(new_cats)
                        yield batch

                    db = SessionLocal()
                    try:
                        mark_done(db, store_id)
                    finally:
                        db.close()

                except Exception as e:
                    db = SessionLocal()
                    try:
                        s = db.query(Store).filter(Store.id == store_id).first()
                        if s:
                            s.status = "active"
                            db.commit()
                    finally:
                        db.close()
                    raise e

            except Exception as e:
                logger.error("crawl_error", url=url, error=str(e), exc_info=True)
