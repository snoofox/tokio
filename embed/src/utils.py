import logging
import signal
import sys


def exit_on_signal(signum, frame):
    logging.info(f"Received signal {signum}, exiting...")
    sys.exit(0)


def register_signals():
    signal.signal(signal.SIGINT, exit_on_signal)
    signal.signal(signal.SIGTERM, exit_on_signal)
