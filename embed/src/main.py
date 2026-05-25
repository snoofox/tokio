import multiprocessing
import signal
import sys
import time
from typing import Any

from config import setup_logger
from inference import main as inference_main
from poller import start_poller
from server import start_server

log = setup_logger(__name__)


def run_inference(ready_event: Any, shutdown_event: Any) -> None:
    inference_main(ready_event, shutdown_event)


def run_poller(shutdown_event: Any) -> None:
    start_poller(shutdown_event)


def main() -> None:
    log.info("Starting up services...")

    shutdown_event = multiprocessing.Event()
    inference_ready = multiprocessing.Event()

    inference_proc = multiprocessing.Process(
        target=run_inference, args=(inference_ready, shutdown_event), name="inference"
    )
    poller_proc = multiprocessing.Process(
        target=run_poller, args=(shutdown_event,), name="poller"
    )
    api_proc = multiprocessing.Process(target=start_server, name="server")

    def handle_sig(sig: int, frame: Any) -> None:
        log.info(f"Received signal {sig}, shutting down...")
        shutdown_event.set()

    signal.signal(signal.SIGINT, handle_sig)
    signal.signal(signal.SIGTERM, handle_sig)

    inference_proc.start()

    if not inference_ready.wait(timeout=300.0):
        log.error("Inference process failed to bind ZMQ in time. Exiting.")
        shutdown_event.set()
        inference_proc.terminate()
        inference_proc.join()
        sys.exit(1)

    log.info("Inference ready. Starting poller and API processes...")
    poller_proc.start()
    api_proc.start()

    try:
        while not shutdown_event.is_set():
            time.sleep(0.5)
            if not inference_proc.is_alive():
                log.error("Inference process died unexpectedly.")
                shutdown_event.set()
                break
            if not poller_proc.is_alive():
                log.error("Poller process died unexpectedly.")
                shutdown_event.set()
                break
            if not api_proc.is_alive():
                log.error("API process died unexpectedly.")
                shutdown_event.set()
                break
    except KeyboardInterrupt:
        shutdown_event.set()

    log.info("Terminating processes...")

    # Uvicorn might block if we don't explicitly terminate it
    if api_proc.is_alive():
        api_proc.terminate()

    inference_proc.join(timeout=15)
    poller_proc.join(timeout=15)
    api_proc.join(timeout=15)

    for p in [inference_proc, poller_proc, api_proc]:
        if p.is_alive():
            log.warning(f"Process {p.name} did not terminate gracefully. Killing it.")
            p.kill()

    log.info("All processes terminated cleanly.")


if __name__ == "__main__":
    multiprocessing.set_start_method("spawn")
    main()
