from datetime import datetime, timezone

from sqlalchemy.orm import Session

from scraper.config import get_logger
from scraper.db.models import Category, Store

logger = get_logger(__name__)


def get_categories(db: Session, ids: list[str]) -> dict[str, str | None]:
    cats = db.query(Category).filter(Category.id.in_(ids)).all()
    return {c.id: c.category for c in cats}


def save_categories(db: Session, cats: dict[str, str | None]):
    for id_, cat in cats.items():
        db.merge(Category(id=id_, category=cat))
    db.commit()


def mark_done(db: Session, store_id: int):
    """Mark store as finished crawling."""
    s = db.query(Store).filter(Store.id == store_id).first()
    if s:
        s.last_crawled = datetime.now(timezone.utc)
        s.status = "active"
        db.commit()


def reset_stuck_stores(db: Session):
    """Reset all 'crawling' stores back to 'active'."""
    count = (
        db.query(Store).filter(Store.status == "crawling").update({"status": "active"})
    )
    db.commit()
    if count > 0:
        logger.info("reset_stuck_stores", count=count)
