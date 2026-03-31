import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio

from scraper.config import get_logger, setup_logging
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
        await asyncio.sleep(PUSH_INTERVAL)
        try:
            flushed = await flush()
            if flushed:
                logger.info("flushed_batch_to_backend")
        except Exception as e:
            logger.error("flush_failed", error=str(e))
            # Critical failure (after tenacity retries): wait 5 mins
            await asyncio.sleep(300)
        finally:
            db.close()

        if not work_done:
            await asyncio.sleep(2)


async def main():
    init_db()
    
    # Simple in-memory queue
    queue = asyncio.Queue()
    
    asyncio.create_task(pusher())
    asyncio.create_task(scheduler_run(queue))

    try:
        while True:
            logger.info("waiting_for_url")
            url = await queue.get()
            logger.info("processing", url=url)

            try:
                async for batch in crawl([url]):
                    db = SessionLocal()
                    try:
                        save(db, batch)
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
