import asyncio
from datetime import datetime, timezone

from redis.asyncio import Redis
from sqlalchemy import or_, text
from sqlalchemy.orm import Session

from scraper.config import SCRAPE_QUEUE, get_logger
from scraper.db.database import SessionLocal
from scraper.db.models import Store

logger = get_logger(__name__)

CHECK_INTERVAL = 300  # seconds between scheduler ticks


def _stores_due(db: Session) -> list[Store]:
    now = datetime.now(timezone.utc)
    result = db.execute(
        text("""
            SELECT id, domain, config, last_crawled, status, crawl_interval, scraper_type FROM stores
            WHERE config IS NOT NULL
            AND (status = 'active' OR status = 'pending')
            AND (last_crawled IS NULL OR last_crawled + (crawl_interval || ' seconds')::interval <= :now)
        """),
        {"now": now},
    )
    rows = result.fetchall()
    stores = []
    for row in rows:
        store = Store()
        store.id = row[0]
        store.domain = row[1]
        store.config = row[2]
        store.last_crawled = row[3]
        store.status = row[4]
        store.crawl_interval = row[5]
        store.scraper_type = row[6]
        stores.append(store)
    return stores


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
                
                # Lock it so next tick doesn't aggressively queue it if crawl is slow
                store.status = 'crawling'
                store.last_crawled = datetime.now(timezone.utc)
                db.commit()

                await r.lpush(SCRAPE_QUEUE, url)
                logger.info(
                    "queued_store", domain=store.domain, interval=store.crawl_interval
                )
        except Exception as e:
            logger.error("scheduler_error", error=str(e))
        finally:
            db.close()
