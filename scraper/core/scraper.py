import httpx
from parsel import Selector
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential

from scraper.config import get_logger

logger = get_logger(__name__)


@retry(
    stop=stop_after_attempt(4),
    wait=wait_exponential(min=1, max=10),
    retry=retry_if_exception(
        lambda e: isinstance(e, (httpx.TimeoutException, httpx.HTTPStatusError))
    ),
)
async def fetch(client: httpx.AsyncClient, url: str) -> Selector:
    logger.debug("fetching_url", url=url)
    r = await client.get(url)
    r.raise_for_status()
    logger.debug("fetched_url", url=url, status=r.status_code)
    return Selector(r.text)


async def crawl(urls: list[str]):
    async with httpx.AsyncClient(
        timeout=10,
        follow_redirects=True,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; TokioBot/1.0; +https://trytokio.in)"
        },
    ) as client:
        for url in urls:
            logger.info("crawling_url", url=url)
            try:
                sel = await fetch(client, url)
                yield sel
            except Exception as e:
                logger.error("crawl_error", url=url, error=str(e), exc_info=True)
