import math
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from scraper.config import get_logger
from scraper.db.models import PriceHistory, Product, Store

logger = get_logger(__name__)


def get_existing_products(db: Session, domain: str) -> dict[str, Product]:
    """Fetch all products for a domain, keyed by ID."""
    products = db.query(Product).filter(Product.id.like(f"shopify:{domain}:%")).all()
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

            if new_price is not None and not math.isclose(
                p.price, float(new_price), rel_tol=1e-5
            ):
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
            p = Product(**item)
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


def reset_stuck_stores(db: Session):
    """Reset all 'crawling' stores back to 'active'."""
    count = (
        db.query(Store).filter(Store.status == "crawling").update({"status": "active"})
    )
    db.commit()
    if count > 0:
        logger.info("reset_stuck_stores", count=count)
