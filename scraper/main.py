from scraper.db import init_db
from scraper.core import crawl


async def main(urls: list[str]):
    init_db()
    async for response in crawl(urls):
        pass
