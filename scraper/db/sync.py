import math
from datetime import datetime, timezone

from sqlalchemy import or_
from sqlalchemy.orm import Session
from tenacity import retry, stop_after_attempt, wait_exponential

from scraper.config import SCRAPER_EMAIL, SCRAPER_PASSWORD, get_logger
from scraper.db.database import SessionLocal
from scraper.db.models import PriceHistory, Product, Store
from scraper.sync.client import sync_products

logger = get_logger(__name__)


@retry(
    stop=stop_after_attempt(10),
    wait=wait_exponential(multiplier=1, min=4, max=60),
    reraise=True,
)
async def flush() -> bool:
    """Push pending products to Go API."""
    db = None
    try:
        db = SessionLocal()
        pending = (
            db.query(Product)
            .filter(
                or_(
                    Product.last_synced_at.is_(None),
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
        pending_ids = [p["id"] for p in data]
        count = len(data)

        # Close connection while doing network IO
        db.close()
        db = None

        try:
            await sync_products(SCRAPER_EMAIL, SCRAPER_PASSWORD, data)
        except Exception as e:
            logger.warning("flush_retry", count=count, error=str(e))
            raise
        
        db = SessionLocal()
        now = datetime.now(timezone.utc)
        db.query(Product).filter(Product.id.in_(pending_ids)).update(
            {"last_synced_at": now, "embed": False}, synchronize_session=False
        )
        db.commit()
        return True
    finally:
        if db:
            db.close()


VOLATILE_FIELDS = {"price", "compare_at_price", "available", "images"}


def save(db: Session, products: list[dict]):
    """Save products to local DB and mark for sync."""
    now = datetime.now(timezone.utc)
    
    ids = [item["id"] for item in products]
    existing = db.query(Product).filter(Product.id.in_(ids)).all()
    p_map = {p.id: p for p in existing}

    for item in products:
        item = item.copy()
        item.pop("embed", None)

        p = p_map.get(item["id"])
        history_needed = False
        needs_embed = False

        if p:
            needs_update = False
            
            # Check history triggers before updates
            new_price = item.get("price")
            new_avail = item.get("available")
            
            if new_price is not None and not math.isclose(p.price, float(new_price), rel_tol=1e-5):
                history_needed = True
            if new_avail is not None and p.available != new_avail:
                history_needed = True

            for k, v in item.items():
                if hasattr(p, k):
                    curr = getattr(p, k)
                    if isinstance(curr, float) and isinstance(v, (float, int)):
                        if not math.isclose(curr, float(v), rel_tol=1e-5):
                            setattr(p, k, v)
                            needs_update = True
                            if k not in VOLATILE_FIELDS:
                                needs_embed = True
                    elif k == "tags" and isinstance(curr, list) and isinstance(v, list):
                        if set(curr or []) != set(v or []):
                            setattr(p, k, v)
                            needs_update = True
                    elif curr != v:
                        setattr(p, k, v)
                        needs_update = True
                        if k not in VOLATILE_FIELDS:
                            needs_embed = True

            if needs_update:
                p.updated_at = now
            if needs_embed:
                p.embed = True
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
