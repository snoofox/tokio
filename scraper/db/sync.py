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


def get_existing_products(db: Session, domain: str) -> dict[str, Product]:
    """Fetch all products for a domain, keyed by ID."""
    products = (
        db.query(Product)
        .filter(Product.id.like(f"shopify:{domain}:%"))
        .all()
    )
    return {p.id: p for p in products}


def save(db: Session, products: list[dict], existing: dict[str, Product] | None = None):
    """Save products to local DB and mark for sync.
    
    For existing products, only update volatile fields (price, availability, images).
    Other fields like category, title, desc are left untouched to preserve manual edits.
    """
    now = datetime.now(timezone.utc)
    
    if existing is None:
        ids = [item["id"] for item in products]
        existing_list = db.query(Product).filter(Product.id.in_(ids)).all()
        existing = {p.id: p for p in existing_list}

    for item in products:
        p = existing.get(item["id"])
        history_needed = False

        if p:
            # Only update volatile fields for existing products
            new_price = item.get("price")
            new_cap = item.get("compare_at_price")
            new_avail = item.get("available")
            new_images = item.get("images")

            if new_price is not None and not math.isclose(p.price, float(new_price), rel_tol=1e-5):
                p.price = float(new_price)
                p.updated_at = now
                history_needed = True

            if new_cap is not None:
                cap_val = float(new_cap) if new_cap else None
                if p.compare_at_price != cap_val:
                    p.compare_at_price = cap_val
                    p.updated_at = now

            if new_avail is not None and p.available != new_avail:
                p.available = new_avail
                p.updated_at = now
                history_needed = True

            if new_images is not None:
                curr_imgs = p.images or []
                if isinstance(curr_imgs, list) and isinstance(new_images, list):
                    if curr_imgs != new_images:
                        p.images = new_images
                        p.updated_at = now
        else:
            # New product - insert everything
            item = item.copy()
            item.pop("embed", None)
            p = Product(**item)
            p.embed = True
            p.updated_at = now
            db.add(p)
            db.flush()
            history_needed = True

        if history_needed:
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
