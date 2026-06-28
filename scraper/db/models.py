from datetime import datetime

from sqlalchemy import JSON, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from scraper.db.base import Base

DEFAULT_CRAWL_INTERVAL = 86400  # 24 hours


class Store(Base):
    __tablename__ = "scraper_stores"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    domain: Mapped[str] = mapped_column(
        String(255), unique=True, nullable=False, index=True
    )
    config: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    last_crawled: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="pending")
    crawl_interval: Mapped[int] = mapped_column(default=DEFAULT_CRAWL_INTERVAL)
    scraper_type: Mapped[str] = mapped_column(String(50), default="shopify")


