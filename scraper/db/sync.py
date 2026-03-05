from datetime import datetime

from sqlalchemy.orm import Session

from scraper.config import SCRAPER_EMAIL, SCRAPER_PASSWORD, get_logger
from scraper.db.models import PriceHistory, Product, Store
from scraper.sync.client import sync_products as sync_via_api

logger = get_logger(__name__)


async def sync_to_api(products: list[dict]):
    """Syncs products to the backend API. Raises exception on failure."""
    if not products:
        return
    # This will raise an exception if retries fail, which is what we want
    await sync_via_api(SCRAPER_EMAIL, SCRAPER_PASSWORD, products)


def sync_to_db(db: Session, products_data: list[dict]):
    """Syncs products to local DB. Raises exception on failure."""
    new_count = 0
    updated_count = 0
    history_count = 0

    for data in products_data:
        item = data.copy()
        item.pop("embed", None)

        product = db.query(Product).filter(Product.id == item["id"]).first()

        should_update_history = False

        if product:
            if product.price != item.get("price") or product.available != item.get(
                "available"
            ):
                should_update_history = True
                history_count += 1

            for key, value in item.items():
                if hasattr(product, key):
                    setattr(product, key, value)

            updated_count += 1
        else:
            product = Product(**item)
            db.add(product)

            should_update_history = True
            new_count += 1
            history_count += 1

        if should_update_history:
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
        "synced_to_db",
        new=new_count,
        updated=updated_count,
        history=history_count,
    )


def update_store_status(db: Session, store_id: int, status: str = "active"):
    """Updates the store status. Raises exception on failure."""
    store = db.query(Store).filter(Store.id == store_id).first()
    if store:
        store.last_crawled = datetime.utcnow()
        store.status = status
        db.commit()
        logger.debug("updated_store_status", store_id=store_id, status=status)
