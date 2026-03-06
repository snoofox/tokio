from datetime import datetime

from sqlalchemy import or_
from sqlalchemy.orm import Session

from scraper.config import SCRAPER_EMAIL, SCRAPER_PASSWORD, get_logger
from scraper.db.models import PriceHistory, Product, Store
from scraper.sync.client import sync_products as sync_via_api

logger = get_logger(__name__)


async def push_pending_to_api(db: Session) -> bool:
    """
    Finds products where last_synced_at is null or older than updated_at,
    and pushes them to the Go API in batches.
    Returns True if work was done, False otherwise.
    """
    pending = (
        db.query(Product)
        .filter(
            or_(
                Product.last_synced_at == None,
                Product.last_synced_at < Product.updated_at,
            )
        )
        .limit(100)  # Sync in batches of 100
        .all()
    )

    if not pending:
        return False

    products_data = []
    for p in pending:
        data = {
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
            "phash": p.phash,
            "embed": True,
        }
        products_data.append(data)

    try:
        logger.info("pushing_to_api", count=len(products_data))
        await sync_via_api(SCRAPER_EMAIL, SCRAPER_PASSWORD, products_data)

        now = datetime.utcnow()
        for p in pending:
            p.last_synced_at = now

        db.commit()
        logger.info("api_push_success", count=len(products_data))
        return True
    except Exception as e:
        db.rollback()
        logger.error("api_push_failed", error=str(e))
        return False


def sync_to_db(db: Session, products_data: list[dict]):
    """Syncs products to local DB only. Marks them as needing sync."""
    new_count = 0
    updated_count = 0
    history_count = 0

    for data in products_data:
        item = data.copy()
        item.pop("embed", None)

        product = db.query(Product).filter(Product.id == item["id"]).first()

        should_update_history = False

        if product:
            changed = False
            for key, value in item.items():
                if hasattr(product, key) and getattr(product, key) != value:
                    setattr(product, key, value)
                    changed = True

            if changed:
                updated_count += 1
                if product.price != item.get("price") or product.available != item.get(
                    "available"
                ):
                    should_update_history = True
                    history_count += 1
        else:
            product = Product(**item)
            db.add(product)
            should_update_history = True
            new_count += 1
            history_count += 1

        if should_update_history:
            db.flush()
            history = PriceHistory(
                product_id=product.id,
                price=product.price,
                compare_at_price=product.compare_at_price,
                available=product.available,
                seen_at=datetime.utcnow(),
            )
            db.add(history)

    db.commit()
    logger.info(
        "synced_to_db", new=new_count, updated=updated_count, history=history_count
    )


def update_store_status(db: Session, store_id: int, status: str = "active"):
    store = db.query(Store).filter(Store.id == store_id).first()
    if store:
        store.last_crawled = datetime.utcnow()
        store.status = status
        db.commit()
        logger.debug("updated_store_status", store_id=store_id, status=status)
