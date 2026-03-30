from datetime import datetime, timezone

from sqlalchemy import or_
from sqlalchemy.orm import Session
from tenacity import retry, stop_after_attempt, wait_exponential

from scraper.config import SCRAPER_EMAIL, SCRAPER_PASSWORD, get_logger
from scraper.db.models import PriceHistory, Product, Store
from scraper.sync.client import sync_products

logger = get_logger(__name__)


@retry(
    stop=stop_after_attempt(10),
    wait=wait_exponential(multiplier=1, min=4, max=60),
    reraise=True,
)
async def flush(db: Session) -> bool:
    """Push pending products to Go API."""
    pending = (
        db.query(Product)
        .filter(
            or_(
                Product.last_synced_at == None,
                Product.last_synced_at < Product.updated_at,
            )
        )
        .limit(100)
        .all()
    )

    if not pending:
        return False

    data = [
        {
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
            "embed": p.embed,
        }
        for p in pending
    ]

    try:
        await sync_products(SCRAPER_EMAIL, SCRAPER_PASSWORD, data)
        now = datetime.now(timezone.utc)
        for p in pending:
            p.last_synced_at = now
            p.embed = False
        db.commit()
        return True
    except Exception as e:
        db.rollback()
        raise e


VOLATILE_FIELDS = {"price", "compare_at_price", "available"}


def save(db: Session, products: list[dict]):
    """Save products to local DB and mark for sync."""
    now = datetime.now(timezone.utc)
    for item in products:
        item = item.copy()
        item.pop("embed", None)

        p = db.query(Product).filter(Product.id == item["id"]).first()
        history_needed = False
        needs_embed = False

        if p:
            old_price = p.price
            old_available = p.available

            for k, v in item.items():
                if hasattr(p, k):
                    curr = getattr(p, k)
                    if curr != v:
                        setattr(p, k, v)
                        if k not in VOLATILE_FIELDS:
                            needs_embed = True

            if old_price != item.get("price") or old_available != item.get("available"):
                history_needed = True

            if needs_embed:
                p.embed = True
                p.updated_at = now
        else:
            p = Product(**item)
            p.embed = True
            p.updated_at = now
            db.add(p)
            history_needed = True

        if history_needed:
            db.flush()
            db.add(
                PriceHistory(
                    product_id=p.id,
                    price=p.price,
                    compare_at_price=p.compare_at_price,
                    available=p.available,
                    seen_at=now,
                )
            )
    db.commit()


def mark_done(db: Session, store_id: int):
    """Mark store as finished crawling."""
    s = db.query(Store).filter(Store.id == store_id).first()
    if s:
        s.last_crawled = datetime.now(timezone.utc)
        s.status = "active"
        db.commit()
