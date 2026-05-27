import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio
import json
import signal

import nats

from scraper.config import get_logger, setup_logging
from scraper.config.config import NATS_KEY, NATS_URL
from scraper.core import crawl
from scraper.db import init_db
from scraper.db.database import SessionLocal
from scraper.db.store import reset_stuck_stores
from scraper.scheduler import run as scheduler_run

setup_logging()
logger = get_logger(__name__)


async def crawler_loop(
    queue: asyncio.Queue[tuple[str, int]], stop_event: asyncio.Event, js
) -> None:
    try:
        while not stop_event.is_set():
            logger.info("waiting_for_url")
            get_task = asyncio.ensure_future(queue.get())
            stop_task = asyncio.ensure_future(stop_event.wait())
            done, pending = await asyncio.wait(
                {get_task, stop_task}, return_when=asyncio.FIRST_COMPLETED
            )
            for t in pending:
                t.cancel()
            if stop_task in done:
                get_task.cancel()
                break

            url, store_id = get_task.result()
            logger.info("processing", url=url)

            try:
                import time

                crawl_start = int(time.time())
                async for batch in crawl([(url, store_id)]):
                    if stop_event.is_set():
                        break
                    for p in batch:
                        msg = {"type": "product", "data": p}
                        await js.publish("scraper.products", json.dumps(msg).encode())
                    logger.info("published_batch", count=len(batch))

                if not stop_event.is_set():
                    marker = {"store_id": store_id, "crawl_start": crawl_start}
                    msg = {"type": "crawl_finished", "data": marker}
                    await js.publish("scraper.products", json.dumps(msg).encode())
                    logger.info("published_crawl_finished", store_id=store_id)

            except Exception as e:
                logger.error("crawl_failed", url=url, error=str(e))
            finally:
                queue.task_done()
    except asyncio.CancelledError:
        pass


async def main() -> None:
    init_db()

    db = SessionLocal()
    try:
        reset_stuck_stores(db)
    finally:
        db.close()

    nc = await nats.connect(NATS_URL, token=NATS_KEY)
    js = nc.jetstream()
    await js.add_stream(name="scraper", subjects=["scraper.*"])

    stop_event = asyncio.Event()
    queue: asyncio.Queue[tuple[str, int]] = asyncio.Queue()

    loop = asyncio.get_running_loop()

    def handle_stop(*_):
        loop.call_soon_threadsafe(stop_event.set)

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            signal.signal(sig, handle_stop)
        except ValueError:
            pass

    crawler_task = asyncio.create_task(crawler_loop(queue, stop_event, js))
    scheduler_task = asyncio.create_task(scheduler_run(queue, stop_event))

    logger.info("scraper_started")
    await asyncio.gather(crawler_task, scheduler_task, return_exceptions=True)

    logger.info("shutting_down")
    db = SessionLocal()
    try:
        reset_stuck_stores(db)
    finally:
        db.close()

    await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
