from urllib.parse import urlparse

from sqlalchemy import text

from scraper.config import get_logger

logger = get_logger(__name__)


def reconcile(db, domain: str, alive_handles: set[str]) -> int:
    # An empty handle set is never trustworthy (an empty sitemap would delete
    # every product). Callers should already guard this, but never let an empty
    # source of truth trigger a mass delete.
    if not alive_handles:
        logger.warning("reconcile_skipped_empty_handles", domain=domain)
        return 0

    row = db.execute(
        text("SELECT id FROM stores WHERE LOWER(domain) = :d"),
        {"d": domain.lower()},
    ).fetchone()
    if row is None:
        return 0

    rows = db.execute(
        text("SELECT id, url FROM products WHERE store_id = :s AND deleted_at IS NULL"),
        {"s": row[0]},
    ).fetchall()

    deleted = 0
    for pid, url in rows:
        path = urlparse(url).path if url else ""
        if "/products/" not in path:
            continue
        handle = path.split("/products/", 1)[1].rstrip("/")
        if handle in alive_handles:
            continue
        res = db.execute(
            text(
                "UPDATE products SET deleted_at = NOW()"
                " WHERE id = :pid AND deleted_at IS NULL"
            ),
            {"pid": pid},
        )
        if res.rowcount:
            deleted += 1

    db.commit()
    logger.info(
        "reconcile_done", domain=domain, checked=len(rows), soft_deleted=deleted
    )
    return deleted
