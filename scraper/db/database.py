from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from scraper.config import DB_URL
from scraper.db.base import Base

engine = create_engine(DB_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    Base.metadata.create_all(bind=engine)
