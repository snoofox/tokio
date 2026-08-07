import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio
import json
import random
import signal
from urllib.parse import urlparse

from sqlalchemy import text

from scraper.config import get_logger, setup_logging
from scraper.core import crawl
from scraper.core.discovery import discover_alive_handles
from scraper.db import init_db
from scraper.db.database import SessionLocal
from scraper.db.reconcile import reconcile
from scraper.db.store import reset_stuck_stores
from scraper.scheduler import run as scheduler_run

setup_logging()
logger = get_logger(__name__)


async def crawl_store(url: str, store_id: int) -> None:
    # Small delay between stores when running sequentially
    await asyncio.sleep(random.uniform(1, 3))
    logger.info("processing", url=url)
    domain = urlparse(url).netloc
    try:
        agen = crawl([(url, store_id)])
        try:
            async for batch in agen:
                if not batch:
                    continue

                db = SessionLocal()
                try:
                    for p in batch:
                        msg = {"type": "product", "data": p}
                        db.execute(
                            text("INSERT INTO scraper_events (payload) VALUES (:payload)"),
                            {"payload": json.dumps(msg)},
                        )
                    db.execute(text("NOTIFY scraper_event"))
                    db.commit()
                    logger.info("published_batch", count=len(batch))
                except Exception as e:
                    db.rollback()
                    logger.error("db_insert_failed", error=str(e))
                    raise
                finally:
                    db.close()
        finally:
            await agen.aclose()

        # Crawl finished cleanly. Soft-delete products the store removed, using
        # the sitemap (never /products.json) as the source of truth.
        try:
            alive = await discover_alive_handles(domain)
            if alive is None:
                logger.warning("reconcile_skipped_no_sitemap", domain=domain)
                return
            db = SessionLocal()
            try:
                reconcile(db, domain, alive)
            finally:
                db.close()
        except Exception as e:
            logger.error("reconcile_failed", domain=domain, error=str(e))
    except Exception as e:
        logger.error("crawl_failed", url=url, error=str(e))


async def dispatcher(
    queue: asyncio.Queue[tuple[str, int]],
    stop_event: asyncio.Event,
) -> None:
    """Pulls URLs from the queue and spawns a task per store."""
    tasks: set[asyncio.Task] = set()
    semaphore = asyncio.Semaphore(1)

    async def _run_store(url: str, store_id: int) -> None:
        async with semaphore:
            await crawl_store(url, store_id)

    def spawn(url: str, store_id: int) -> None:
        task = asyncio.create_task(_run_store(url, store_id))
        tasks.add(task)
        task.add_done_callback(lambda t: (tasks.discard(t), queue.task_done()))

    stop_task = asyncio.create_task(stop_event.wait())
    try:
        while not stop_task.done():
            get_task = asyncio.create_task(queue.get())
            done, _ = await asyncio.wait(
                {get_task, stop_task}, return_when=asyncio.FIRST_COMPLETED
            )

            if stop_task in done:
                # If item was already dequeued, spawn it rather than dropping it
                if get_task in done:
                    spawn(*get_task.result())
                else:
                    get_task.cancel()
                break

            spawn(*get_task.result())
    except asyncio.CancelledError:
        pass
    finally:
        stop_task.cancel()
        tasks = {t for t in tasks if not t.done()}
        if tasks:
            for t in tasks:
                t.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)


async def main() -> None:
    init_db()

    db = SessionLocal()
    try:
        reset_stuck_stores(db)
    finally:
        db.close()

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

    dispatcher_task = asyncio.create_task(dispatcher(queue, stop_event))
    scheduler_task = asyncio.create_task(scheduler_run(queue, stop_event))

    logger.info("scraper_started")
    await asyncio.gather(dispatcher_task, scheduler_task)

    logger.info("shutting_down")
    db = SessionLocal()
    try:
        reset_stuck_stores(db)
    finally:
        db.close()


if __name__ == "__main__":
    asyncio.run(main())
