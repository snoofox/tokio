import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio

import redis.asyncio as redis

from scraper.config import REDIS_URL, SCRAPE_QUEUE, get_logger, setup_logging
from scraper.core import crawl
from scraper.db import init_db
from scraper.db.database import SessionLocal
from scraper.db.sync import sync_to_api, sync_to_db

setup_logging()
logger = get_logger(__name__)


async def main():
    init_db()
    r = redis.from_url(REDIS_URL)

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
                        await sync_to_api(products)
                        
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
        await r.aclose()


if __name__ == "__main__":
    asyncio.run(main())
