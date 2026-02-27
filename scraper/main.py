import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio

import redis.asyncio as redis

from scraper.config import REDIS_URL, SCRAPE_QUEUE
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
                    print("[product]", response)
    finally:
        await r.aclose()


if __name__ == "__main__":
    asyncio.run(main())
