from collections.abc import AsyncIterator
from datetime import datetime, timezone
from urllib.parse import urlparse

from curl_cffi import requests as cffi_requests

import random
from scraper.config import get_logger, DEBUG, PROXIES
from scraper.core.scrapers import REGISTRY
from scraper.db.database import SessionLocal
from scraper.db.models import Store
from scraper.db.schemas import StoreConfig
from scraper.db.store import mark_done

logger = get_logger(__name__)




async def crawl(jobs: list[tuple[str, int]]) -> AsyncIterator[list[dict]]:
    session_kwargs = {
        "timeout": 10,
        "allow_redirects": True,
        "impersonate": "chrome",
    }

    if PROXIES:
        proxy_url = random.choice(PROXIES)
        session_kwargs["proxies"] = {"http": proxy_url, "https": proxy_url}
        logger.info("using_proxy", proxy=proxy_url)

    async with cffi_requests.AsyncSession(**session_kwargs) as client:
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
