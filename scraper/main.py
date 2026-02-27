import redis.asyncio as redis

from scraper.config.config import REDIS_URL, SCRAPE_QUEUE
from scraper.core import crawl
from scraper.db import init_db


async def main():
    init_db()
    r = redis.from_url(REDIS_URL)

    try:
        while True:
            result = await r.brpop([SCRAPE_QUEUE], timeout=0)  # type: ignore[misc]
            if result:
                _, url = result
                url = url.decode("utf-8")
                async for response in crawl([url]):
                    pass
    finally:
        await r.aclose()
