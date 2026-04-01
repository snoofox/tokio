import asyncio
import hashlib
from urllib.parse import urlparse

import boto3
import httpx
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential

from scraper.config import (
    S3_ACCESS_KEY,
    S3_BUCKET,
    S3_ENDPOINT,
    S3_PUBLIC_URL,
    S3_SECRET_KEY,
    get_logger,
)

logger = get_logger(__name__)

_s3 = None


def _get_s3():
    global _s3
    if _s3 is None:
        endpoint = (
            f"https://{S3_ENDPOINT}"
            if not S3_ENDPOINT.startswith("http")
            else S3_ENDPOINT
        )
        _s3 = boto3.client(
            "s3",
            endpoint_url=endpoint,
            aws_access_key_id=S3_ACCESS_KEY,
            aws_secret_access_key=S3_SECRET_KEY,
        )
    return _s3


@retry(
    stop=stop_after_attempt(4),
    wait=wait_exponential(min=1, max=10),
    retry=retry_if_exception(
        lambda err: isinstance(
            err, (httpx.TimeoutException, httpx.HTTPStatusError, httpx.RequestError)
        )
    ),
)
async def _download(client: httpx.AsyncClient, url: str) -> tuple[bytes, str]:
    r = await client.get(url, follow_redirects=True)
    r.raise_for_status()
    return r.content, r.headers.get("content-type", "image/jpeg")


def _upload(buf: bytes, key: str, ctype: str):
    s3 = _get_s3()
    s3.put_object(Bucket=S3_BUCKET, Key=key, Body=buf, ContentType=ctype)


async def process_images(
    client: httpx.AsyncClient,
    urls: list[str],
    product_id: str,
    cache: dict[str, str] | None = None,
) -> tuple[list[str], list[str]]:
    """Downloads images and uploads them to S3. Returns (new_urls, og_urls).

    cache: {original_url: s3_url} for images already uploaded in a previous crawl.
    Those URLs are returned immediately from the cache — no network call needed.
    """
    if not urls:
        return [], []

    cache = cache or {}

    async def _process_one(url: str) -> tuple[str, str]:
        if url in cache:
            return cache[url], url
        logger.debug("image_cache_miss", url=url)
        path = urlparse(url).path
        name = path.split("/")[-1]
        if not name or "." not in name:
            name = "image.jpg"
        url_hash = hashlib.md5(url.encode()).hexdigest()[:8]
        key = f"images/{product_id}/{url_hash}_{name}"
        s3_url = f"{S3_PUBLIC_URL.rstrip('/')}/{key}"
        try:
            buf, ctype = await _download(client, url)
            await asyncio.to_thread(_upload, buf, key, ctype)
            return s3_url, url
        except Exception as err:
            logger.error("image_processing_failed", url=url, err=str(err))
            return url, url

    results = await asyncio.gather(*[_process_one(u) for u in urls])
    return [n for n, _ in results], [o for _, o in results]
