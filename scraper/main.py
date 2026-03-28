import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio

import redis.asyncio as redis

from scraper.config import REDIS_URL, SCRAPE_QUEUE, get_logger, setup_logging
from scraper.core import crawl
from scraper.db import init_db
from scraper.db.database import SessionLocal
from scraper.db.sync import flush, save
from scraper.scheduler import run as scheduler_run

setup_logging()
logger = get_logger(__name__)


async def pusher():
    """Background worker to flush products to API."""
    logger.info("pusher_started")
    while True:
        db = SessionLocal()
        work_done = False
        try:
            work_done = await flush(db)
        except Exception as e:
            logger.error("pusher_error", error=str(e))
            # Critical failure (after tenacity retries): wait 5 mins
            await asyncio.sleep(300)
        finally:
            db.close()

        if not work_done:
            await asyncio.sleep(2)


async def main():
    init_db()
    r = redis.from_url(REDIS_URL)
    asyncio.create_task(pusher())
    asyncio.create_task(scheduler_run(r))

    try:
        while True:
            logger.info("waiting_for_url")
            result = await r.brpop([SCRAPE_QUEUE], timeout=0)  # type: ignore
            if result:
                _, url = result
                url = url.decode("utf-8")
                logger.info("processing", url=url)

                db = SessionLocal()
                try:
                    async for batch in crawl([url]):
                        save(db, batch)
                        logger.info("saved_batch", count=len(batch))
                except Exception as e:
                    logger.error("crawl_failed", url=url, error=str(e))
                finally:
                    db.close()
    finally:
        await r.aclose()


if __name__ == "__main__":
    asyncio.run(main())
