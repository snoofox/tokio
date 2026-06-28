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


async def crawler_loop(
    queue: asyncio.Queue[tuple[str, int]], stop_event: asyncio.Event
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
                async for batch in crawl([(url, store_id)]):
                    if stop_event.is_set():
                        break

                    if not batch:
                        continue

                    db = SessionLocal()
                    try:
                        for p in batch:
                            msg = {"type": "product", "data": p}
                            db.execute(
                                text("INSERT INTO scraper_events (payload) VALUES (:payload)"),
                                {"payload": json.dumps(msg)}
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

    crawler_task = asyncio.create_task(crawler_loop(queue, stop_event))
    scheduler_task = asyncio.create_task(scheduler_run(queue, stop_event))

    logger.info("scraper_started")
    await asyncio.gather(crawler_task, scheduler_task, return_exceptions=True)

    logger.info("shutting_down")
    db = SessionLocal()
    try:
        reset_stuck_stores(db)
    finally:
        db.close()


if __name__ == "__main__":
    asyncio.run(main())
