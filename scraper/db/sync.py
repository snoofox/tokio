from scraper.config import get_logger, SCRAPER_EMAIL, SCRAPER_PASSWORD
from scraper.sync.client import sync_products as sync_via_api
from scraper.db.models import Store
from datetime import datetime
from sqlalchemy.orm import Session

logger = get_logger(__name__)


def sync_to_api(products: list[dict]):
    """Syncs products to the backend API using the authenticated client."""
    if not products:
        return
    try:
        sync_via_api(SCRAPER_EMAIL, SCRAPER_PASSWORD, products)
    except Exception as e:
        logger.error("api_sync_error", error=str(e), exc_info=True)


def update_store_status(db: Session, store_id: int, status: str = "active"):
    """Updates the store's last_crawled timestamp and status."""
    store = db.query(Store).filter(Store.id == store_id).first()
    if store:
        store.last_crawled = datetime.utcnow()
        store.status = status
        db.commit()
        logger.debug("updated_store_status", store_id=store_id, status=status)
