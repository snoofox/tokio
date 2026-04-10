import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio
from urllib.parse import urlparse

from scraper.config import PUSH_INTERVAL, get_logger, setup_logging
from scraper.core import crawl
from scraper.db import init_db
from scraper.db.database import SessionLocal
from scraper.db.sync import flush, get_existing_products, save
from scraper.scheduler import run as scheduler_run

setup_logging()
logger = get_logger(__name__)


async def pusher() -> None:
    """Background worker to flush products to API."""
    logger.info("pusher_started")
    while True:
        await asyncio.sleep(PUSH_INTERVAL)
        try:
            flushed = await flush()
            if flushed:
                logger.info("flushed_batch_to_backend")
        except Exception as e:
            logger.error("flush_giveup", error=str(e))
            await asyncio.sleep(300)


async def main() -> None:
    init_db()
    
    queue: asyncio.Queue[str] = asyncio.Queue()
    
    asyncio.create_task(pusher())
    asyncio.create_task(scheduler_run(queue))

    try:
        while True:
            logger.info("waiting_for_url")
            url = await queue.get()
            logger.info("processing", url=url)

            try:
                domain = urlparse(url).netloc
                
                db = SessionLocal()
                try:
                    existing = get_existing_products(db, domain)
                    logger.info("fetched_existing", domain=domain, count=len(existing))
                finally:
                    db.close()
                
                async for batch in crawl([url], existing):
                    db = SessionLocal()
                    try:
                        save(db, batch, existing)
                        logger.info("saved_batch", count=len(batch))
                    finally:
                        db.close()
            except Exception as e:
                logger.error("crawl_failed", url=url, error=str(e))
            finally:
                queue.task_done()
    except asyncio.CancelledError:
        pass


if __name__ == "__main__":
    asyncio.run(main())
