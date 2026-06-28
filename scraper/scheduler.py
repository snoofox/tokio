import asyncio
from datetime import datetime, timezone

from sqlalchemy import text

from scraper.config import get_logger
from scraper.core.scrapers import REGISTRY
from scraper.db.database import SessionLocal

logger = get_logger(__name__)

CHECK_INTERVAL = 300  # seconds between scheduler ticks


def _stores_due(db) -> list[dict]:
    now = datetime.now(timezone.utc)
    result = db.execute(
        text("""
            SELECT id, domain, config, last_crawled, status, crawl_interval, scraper_type FROM scraper_stores
            WHERE config IS NOT NULL
            AND (status = 'active' OR status = 'pending')
            AND (last_crawled IS NULL OR last_crawled + (crawl_interval || ' seconds')::interval <= :now)
        """),
        {"now": now},
    )
    return [dict(row._mapping) for row in result.fetchall()]


def _store_url(scraper_type: str, domain: str, config: dict) -> str | None:
    if config.get("crawl_url"):
        return config["crawl_url"]
    scraper = REGISTRY.get(scraper_type)
    if scraper is None:
        return None
    fn = getattr(scraper, "store_url", None)
    return fn(domain) if fn else None


async def run(queue: asyncio.Queue[tuple[str, int]], stop_event: asyncio.Event) -> None:
    """Periodically queue stores that are due for a re-crawl."""
    logger.info("scheduler_started", check_interval=CHECK_INTERVAL)
    while not stop_event.is_set():
        db = SessionLocal()
        try:
            due = _stores_due(db)
            for store in due:
                if stop_event.is_set():
                    break
                url = _store_url(store["scraper_type"], store["domain"], store["config"] or {})
                if url is None:
                    logger.debug(
                        "skipping_store_no_url",
                        domain=store["domain"],
                        scraper_type=store["scraper_type"],
                    )
                    continue

                # Lock it so next tick doesn't re-queue while crawl is in progress
                db.execute(
                    text("UPDATE scraper_stores SET status = 'crawling' WHERE id = :id"),
                    {"id": store["id"]},
                )
                db.commit()

                await queue.put((url, store["id"]))
                logger.info(
                    "queued_store",
                    domain=store["domain"],
                    interval=store["crawl_interval"],
                )
        except Exception as e:
            logger.error("scheduler_error", error=str(e))
        finally:
            db.close()

        stop = asyncio.ensure_future(stop_event.wait())
        sleep = asyncio.ensure_future(asyncio.sleep(CHECK_INTERVAL))
        done, pending = await asyncio.wait(
            {stop, sleep}, return_when=asyncio.FIRST_COMPLETED
        )
        for t in pending:
            t.cancel()
        if stop in done:
            break
