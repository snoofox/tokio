import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncio
import json
import signal

from sqlalchemy import text

from scraper.config import get_logger, setup_logging
from scraper.core import crawl
from scraper.db import init_db
from scraper.db.database import SessionLocal
from scraper.db.store import reset_stuck_stores
from scraper.scheduler import run as scheduler_run

setup_logging()
logger = get_logger(__name__)

MAX_CONCURRENT = 5


async def crawl_store(url: str, store_id: int) -> None:
    logger.info("processing", url=url)
    try:
        async for batch in crawl([(url, store_id)]):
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
    except Exception as e:
        logger.error("crawl_failed", url=url, error=str(e))


async def dispatcher(
    queue: asyncio.Queue[tuple[str, int]],
    stop_event: asyncio.Event,
) -> None:
    """Pulls URLs from the queue and spawns a task per store.

    Only dequeues when below MAX_CONCURRENT active tasks, so the tasks set
    stays bounded and shutdown waits for at most MAX_CONCURRENT crawls.
    """
    tasks: set[asyncio.Task] = set()

    def spawn(url: str, store_id: int) -> None:
        task = asyncio.create_task(crawl_store(url, store_id))
        tasks.add(task)
        task.add_done_callback(lambda _: queue.task_done())

    stop_task = asyncio.create_task(stop_event.wait())
    try:
        while not stop_task.done():
            # Prune finished tasks before checking capacity
            # (done callbacks are scheduled but may not have run yet)
            tasks = {t for t in tasks if not t.done()}

            if len(tasks) >= MAX_CONCURRENT:
                # At capacity — wait for a slot or shutdown
                await asyncio.wait(tasks | {stop_task}, return_when=asyncio.FIRST_COMPLETED)
                continue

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

    logger.info("scraper_started", max_concurrent=MAX_CONCURRENT)
    await asyncio.gather(dispatcher_task, scheduler_task)

    logger.info("shutting_down")
    db = SessionLocal()
    try:
        reset_stuck_stores(db)
    finally:
        db.close()


if __name__ == "__main__":
    asyncio.run(main())
