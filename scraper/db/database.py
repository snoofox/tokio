from sqlalchemy import create_engine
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


def init_db():
    logger.debug("initializing_database")
    Base.metadata.create_all(bind=engine)
    logger.debug("database_initialized")
