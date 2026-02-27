import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio

import redis.asyncio as redis

from scraper.config import REDIS_URL, SCRAPE_QUEUE, get_logger, setup_logging
from scraper.core import crawl
from scraper.db import init_db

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
                try:
                    async for response in crawl([url]):
                        logger.info("\n\nscraped_product", url=url, data=response)
                except Exception as e:
                    logger.error(
                        "processing_error", url=url, error=str(e), exc_info=True
                    )
    except Exception as e:
        logger.error("main_loop_error", error=str(e), exc_info=True)
    finally:
        await r.aclose()


if __name__ == "__main__":
    asyncio.run(main())
