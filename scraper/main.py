import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio

import redis.asyncio as redis

from scraper.config import REDIS_URL, SCRAPE_QUEUE, get_logger, setup_logging
from scraper.core import crawl
from scraper.db import init_db
from scraper.db.database import SessionLocal
from scraper.db.sync import push_pending_to_api, sync_to_db

setup_logging()
logger = get_logger(__name__)


async def api_pusher():
    """
    Background worker that constantly looks for products in the local DB
    that haven't been synced to the Go API yet.
    """
    logger.info("api_pusher_started")
    while True:
        db = SessionLocal()
        work_done = False
        try:
            work_done = await push_pending_to_api(db)
        except Exception as e:
            logger.error("api_pusher_error", error=str(e))
        finally:
            db.close()

        # If we did work, loop immediately. If not, wait a bit.
        if not work_done:
            await asyncio.sleep(2)

async def main():
    init_db()
    r = redis.from_url(REDIS_URL)

    pusher_task = asyncio.create_task(api_pusher())

    try:
        while True:
            logger.info("waiting_for_url", queue=SCRAPE_QUEUE)
            result = await r.brpop([SCRAPE_QUEUE], timeout=0)  # type: ignore[misc]
            if result:
                _, url = result
                url = url.decode("utf-8")
                logger.info("processing_url", url=url)

                db = SessionLocal()
                try:
                    async for products in crawl([url]):
                        sync_to_db(db, products)
                        logger.info("page_processed", url=url, count=len(products))
                except Exception as e:
                    logger.error(
                        "processing_failed", url=url, error=str(e), exc_info=True
                    )
                finally:
                    db.close()
                    logger.debug("db_session_closed", url=url)
    except Exception as e:
        logger.error("main_loop_error", error=str(e), exc_info=True)
    finally:
        pusher_task.cancel()
        await r.aclose()


if __name__ == "__main__":
    asyncio.run(main())
