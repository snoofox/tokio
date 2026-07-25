from collections.abc import AsyncIterator
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx
from tenacity import (
    retry,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from scraper.config import get_logger, DEBUG
from scraper.core.scrapers import REGISTRY
from scraper.db.database import SessionLocal
from scraper.db.models import Store
from scraper.db.schemas import StoreConfig
from scraper.db.store import mark_done

logger = get_logger(__name__)

USER_AGENT = "TokioBot/1.0"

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
    logger.debug("fetching_json_url", url=url, headers=dict(client.headers))
    r = await client.get(url)
    logger.debug("fetch_json_response", url=url, status=r.status_code, headers=dict(r.headers))
    try:
        r.raise_for_status()
    except httpx.HTTPStatusError as e:
        extra = {}
        if DEBUG and e.response:
            extra["response_headers"] = dict(e.response.headers)
            extra["response_text"] = e.response.text[:1000]
            
        logger.warning(
            "fetch_json_http_error",
            url=url,
            status=e.response.status_code,
            **extra
        )
        raise e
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
                try:
                    domain = urlparse(url).netloc

                    db = SessionLocal()
                    try:
                        store = db.query(Store).filter(Store.id == store_id).first()
                        if store is None:
                            logger.warning("store_not_found_skipping", store_id=store_id)
                            continue
                        if store.config is None:
                            logger.warning(
                                "store_config_missing_skipping", store_id=store_id
                            )
                            raise ValueError("store_config_missing")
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
                        raise ValueError(f"unknown_scraper_type: {scraper_type}")

                    async for batch in scraper.crawl(client, url, cfg, domain):
                        yield batch

                    db = SessionLocal()
                    try:
                        mark_done(db, store_id)
                    finally:
                        db.close()

                except BaseException as e:
                    db = SessionLocal()
                    try:
                        try:
                            s = db.query(Store).filter(Store.id == store_id).first()
                            if s:
                                s.status = "active"
                                s.last_crawled = datetime.now(timezone.utc)
                                db.commit()
                        except Exception as db_err:
                            logger.error("db_cleanup_error", store_id=store_id, error=str(db_err))
                    finally:
                        db.close()
                    raise

            except Exception as e:
                logger.error("crawl_error", url=url, error=str(e), exc_info=True)
                raise
