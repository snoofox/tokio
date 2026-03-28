import asyncio
from datetime import datetime, timezone

from redis.asyncio import Redis
from sqlalchemy import or_
from sqlalchemy.orm import Session

from scraper.config import SCRAPE_QUEUE, get_logger
from scraper.db.database import SessionLocal
from scraper.db.models import Store

logger = get_logger(__name__)

CHECK_INTERVAL = 300  # seconds between scheduler ticks


def _stores_due(db: Session) -> list[Store]:
    now = datetime.now(timezone.utc)
    return (
        db.query(Store)
        .filter(
            Store.config != None,
            or_(
                Store.status == "active",
                Store.status == "pending",
            ),
            or_(
                Store.last_crawled == None,
                Store.last_crawled + Store.crawl_interval <= now,  # type: ignore
            ),
        )
        .all()
    )


def _store_url(store: Store) -> str | None:
    if store.scraper_type == "shopify":
        return f"https://{store.domain}/products.json"
    return None


async def run(r: Redis):
    """Periodically queue stores that are due for a re-crawl."""
    logger.info("scheduler_started", check_interval=CHECK_INTERVAL)
    while True:
        await asyncio.sleep(CHECK_INTERVAL)
        db = SessionLocal()
        try:
            due = _stores_due(db)
            if not due:
                continue
            for store in due:
                url = _store_url(store)
                if url is None:
                    logger.debug(
                        "skipping_store_no_url",
                        domain=store.domain,
                        scraper_type=store.scraper_type,
                    )
                    continue
                await r.lpush(SCRAPE_QUEUE, url)
                logger.info(
                    "queued_store", domain=store.domain, interval=store.crawl_interval
                )
        except Exception as e:
            logger.error("scheduler_error", error=str(e))
        finally:
            db.close()
