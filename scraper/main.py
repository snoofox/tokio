import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import List
from urllib.parse import urlparse

import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Security
from fastapi.security.api_key import APIKeyHeader
from pydantic import BaseModel
from sqlalchemy import or_

from scraper.config import get_logger, setup_logging
from scraper.config.config import API_KEY
from scraper.core import crawl
from scraper.db import init_db
from scraper.db.database import SessionLocal
from scraper.db.models import Product
from scraper.db.sync import get_existing_products, reset_stuck_stores, save
from scraper.scheduler import run as scheduler_run

setup_logging()
logger = get_logger(__name__)


class AckRequest(BaseModel):
    product_ids: List[str]


async def crawler_loop(queue: asyncio.Queue[str], stop_event: asyncio.Event) -> None:
    try:
        while True:
            logger.info("waiting_for_url")
            get = asyncio.ensure_future(queue.get())
            stop = asyncio.ensure_future(stop_event.wait())
            done, pending = await asyncio.wait(
                {get, stop}, return_when=asyncio.FIRST_COMPLETED
            )
            for t in pending:
                t.cancel()
            if stop in done:
                get.cancel()
                break
            url = get.result()

            logger.info("processing", url=url)

            try:
                domain = urlparse(url).netloc

                db = SessionLocal()
                try:
                    existing = get_existing_products(db, domain)
                    logger.info("fetched_existing", domain=domain, count=len(existing))
                finally:
                    db.close()

                async for batch in crawl([url], existing):
                    if stop_event.is_set():
                        break
                    db = SessionLocal()
                    try:
                        save(db, batch, existing)
                        logger.info("saved_batch", count=len(batch))
                    finally:
                        db.close()
            except Exception as e:
                logger.error("crawl_failed", url=url, error=str(e))
            finally:
                queue.task_done()
    except asyncio.CancelledError:
        pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()

    db = SessionLocal()
    try:
        reset_stuck_stores(db)
    finally:
        db.close()

    stop_event = asyncio.Event()
    queue: asyncio.Queue[str] = asyncio.Queue()

    crawler_task = asyncio.create_task(crawler_loop(queue, stop_event))
    scheduler_task = asyncio.create_task(scheduler_run(queue, stop_event))

    yield

    logger.info("shutting_down")
    stop_event.set()
    await asyncio.gather(crawler_task, scheduler_task, return_exceptions=True)

    db = SessionLocal()
    try:
        reset_stuck_stores(db)
    finally:
        db.close()


app = FastAPI(lifespan=lifespan)

_api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


def require_api_key(key: str | None = Security(_api_key_header)) -> None:
    if key != API_KEY:
        raise HTTPException(status_code=401, detail="unauthorized")


@app.get("/products", dependencies=[Depends(require_api_key)])
def sync_products(offset: int = 0, limit: int = 500):
    db = SessionLocal()
    try:
        pending = (
            db.query(Product)
            .filter(
                or_(Product.synced_at.is_(None), Product.synced_at < Product.updated_at)
            )
            .order_by(Product.updated_at.asc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return [
            {
                "id": p.id,
                "url": p.url,
                "title": p.title,
                "brand": p.brand,
                "price": p.price,
                "compare_at_price": p.compare_at_price,
                "currency": p.currency,
                "color": p.color,
                "fabric": p.fabric,
                "fit": p.fit,
                "gender": p.gender,
                "category": p.category,
                "desc": p.desc,
                "tags": p.tags,
                "images": p.images,
                "available": p.available,
            }
            for p in pending
        ]
    finally:
        db.close()


@app.post("/products/ack", dependencies=[Depends(require_api_key)])
def ack_products(req: AckRequest):
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        db.query(Product).filter(Product.id.in_(req.product_ids)).update(
            {"synced_at": now}, synchronize_session=False
        )
        db.commit()
        return {"status": "ok"}
    finally:
        db.close()


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=5005)
