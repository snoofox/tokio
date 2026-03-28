from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from scraper.config import DB_URL, get_logger
from scraper.db.base import Base

logger = get_logger(__name__)

engine = create_engine(DB_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


_MIGRATIONS = [
    "ALTER TABLE stores ADD COLUMN IF NOT EXISTS crawl_interval INTEGER DEFAULT 7200",
    "ALTER TABLE stores ADD COLUMN IF NOT EXISTS scraper_type VARCHAR(50) DEFAULT 'shopify'",
    "ALTER TABLE products ADD COLUMN IF NOT EXISTS embed BOOLEAN DEFAULT TRUE NOT NULL",
]


def init_db():
    logger.debug("initializing_database")
    Base.metadata.create_all(bind=engine)
    with engine.connect() as conn:
        for sql in _MIGRATIONS:
            conn.execute(text(sql))
        conn.commit()
    logger.debug("database_initialized")
