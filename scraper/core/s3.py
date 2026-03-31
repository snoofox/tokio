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
    s3.put_object(
        Bucket=S3_BUCKET, Key=key, Body=buf, ContentType=ctype, ACL="public-read"
    )


async def process_images(
    client: httpx.AsyncClient, urls: list[str], product_id: str
) -> tuple[list[str], list[str]]:
    """Downloads images and uploads them to S3. Returns (new_urls, og_urls)."""
    if not urls:
        return [], []

    new_urls: list[str] = []
    og_urls: list[str] = []

    async def _process_one(url: str) -> tuple[str, str]:
        try:
            buf, ctype = await _download(client, url)
            
            # Use original filename prefix but enforce uniqueness and normalize ext
            path = urlparse(url).path
            name = path.split("/")[-1]
            if not name or "." not in name:
                name = "image.jpg"
                
            # Create a 8-char hash of the URL to guarantee unique, deterministic filenames
            url_hash = hashlib.md5(url.encode()).hexdigest()[:8]
                
            # Use product_id dir to avoid any domain/provider collisions deterministically
            key = f"images/{product_id}/{url_hash}_{name}"

            await asyncio.to_thread(_upload, buf, key, ctype)

            return f"{S3_PUBLIC_URL.rstrip('/')}/{key}", url
        except Exception as err:
            logger.error("image_processing_failed", url=url, err=str(err))
            return url, url

    tasks = [_process_one(u) for u in urls]
    results = await asyncio.gather(*tasks)

    for n, o in results:
        new_urls.append(n)
        og_urls.append(o)

    return new_urls, og_urls
