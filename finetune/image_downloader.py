import argparse
import asyncio
import json
from pathlib import Path
from urllib.parse import quote

import aiohttp
from tenacity import (
    AsyncRetrying,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)
from tqdm.asyncio import tqdm

DDG_PROXY = "https://external-content.duckduckgo.com/iu/?u={}&f=1"
TIMEOUT = aiohttp.ClientTimeout(total=30)
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    ),
    "Referer": "https://duckduckgo.com/",
}


async def download(
    session: aiohttp.ClientSession,
    url: str,
    dest: Path,
    sem: asyncio.Semaphore,
    out_fh,
    product: dict,
) -> bool:
    proxy_url = DDG_PROXY.format(quote(url, safe=""))
    async with sem:
        try:
            async for attempt in AsyncRetrying(
                retry=retry_if_exception_type(
                    (aiohttp.ClientError, asyncio.TimeoutError, ValueError)
                ),
                stop=stop_after_attempt(5),
                wait=wait_exponential(multiplier=1, min=2, max=30),
                reraise=True,
            ):
                with attempt:
                    async with session.get(
                        proxy_url, headers=HEADERS, timeout=TIMEOUT
                    ) as r:
                        if r.status != 200:
                            raise aiohttp.ClientResponseError(
                                r.request_info, r.history, status=r.status
                            )
                        data = await r.read()
                        if len(data) < 512:
                            raise ValueError(f"suspiciously small ({len(data)} bytes)")
                        dest.write_bytes(data)
        except Exception as e:
            print(f"\n  FAILED {dest.name}: {e}")
            return False

    p_out = product.copy()
    p_out["image_path"] = str(dest)
    out_fh.write(json.dumps(p_out, ensure_ascii=False) + "\n")
    out_fh.flush()
    return True


async def run(products: list[dict], img_dir: Path, workers: int, out_path: Path):
    img_dir.mkdir(parents=True, exist_ok=True)

    # resume: load already-completed ids from existing output
    done: set[str] = set()
    if out_path.exists():
        with open(out_path) as fh:
            for line in fh:
                try:
                    done.add(json.loads(line)["id"])
                except Exception:
                    pass
        print(f"Resuming — {len(done)} already done")

    pending = []
    with open(out_path, "a") as out_fh:
        for p in products:
            if str(p["id"]) in done:
                continue
            imgs = p.get("images") or p.get("Images") or []
            if not imgs:
                continue
            safe = str(p["id"]).replace("/", "_").replace(":", "_")
            dest = img_dir / f"{safe}.jpg"
            # also skip if file already exists and wasn't recorded (e.g. interrupted mid-write)
            if dest.exists() and dest.stat().st_size > 512:
                done.add(str(p["id"]))
                p_out = p.copy()
                p_out["image_path"] = str(dest)
                out_fh.write(json.dumps(p_out, ensure_ascii=False) + "\n")
                out_fh.flush()
                continue
            pending.append((p, dest, imgs[0]))

    print(f"To download: {len(pending)} | Already done: {len(done)}")
    if not pending:
        return

    sem = asyncio.Semaphore(workers)
    connector = aiohttp.TCPConnector(limit=workers, ttl_dns_cache=300)

    with open(out_path, "a") as out_fh:
        async with aiohttp.ClientSession(connector=connector) as session:
            tasks = [
                asyncio.create_task(download(session, url, dest, sem, out_fh, p))
                for p, dest, url in pending
            ]
            ok = sum(
                [
                    await t
                    async for t in tqdm(
                        asyncio.as_completed(tasks),
                        total=len(tasks),
                        desc="Downloading",
                    )
                ]
            )

    failed = len(pending) - ok
    print(f"Done — {ok} downloaded, {failed} failed → {out_path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--products", default="products.json")
    ap.add_argument("--img-dir", default="images")
    ap.add_argument("--out", default="products_dl.jsonl")
    ap.add_argument("--workers", type=int, default=64)
    args = ap.parse_args()

    with open(args.products) as fh:
        content = fh.read().strip()
        if content.startswith('['):
            raw = json.loads(content)
        else:
            raw = [json.loads(line) for line in content.split('\n') if line.strip()]
    print(f"Loaded {len(raw)} products")

    # normalise id field
    for p in raw:
        if "ID" in p:
            p["id"] = p["ID"]
        if "Category" in p:
            p["category"] = p["Category"]
        p["id"] = str(p["id"])

    asyncio.run(run(raw, Path(args.img_dir), args.workers, Path(args.out)))


if __name__ == "__main__":
    main()
