import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import argparse

from scraper.db.database import SessionLocal
from scraper.db.models import Store


def main():
    parser = argparse.ArgumentParser(description="Manual Scraper Trigger")
    parser.add_argument(
        "domain", type=str, help="The domain of the store to trigger (e.g. shop.com)"
    )
    args = parser.parse_args()

    db = SessionLocal()
    try:
        store = db.query(Store).filter(Store.domain == args.domain).first()
        if not store:
            print(f"❌ Store '{args.domain}' not found in database.")
            return

        store.last_crawled = None
        store.status = "active"
        db.commit()
        print(
            f"✅ Successfully triggered crawl for '{args.domain}'. The background scheduler will pick it up instantly."
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
