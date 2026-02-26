import httpx
from parsel import Selector
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential


@retry(
    stop=stop_after_attempt(4),
    wait=wait_exponential(min=1, max=10),
    retry=retry_if_exception(
        lambda e: isinstance(e, (httpx.TimeoutException, httpx.HTTPStatusError))
    ),
)
async def fetch(client: httpx.AsyncClient, url: str) -> Selector:
    r = await client.get(url)
    r.raise_for_status()
    return Selector(r.text)


async def crawl(urls: list[str]):
    async with httpx.AsyncClient(timeout=10, headers={"User-Agent": "..."}) as client:
        for url in urls:
            sel = await fetch(client, url)
            yield sel
