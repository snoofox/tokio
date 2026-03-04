from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Boolean, Text, JSON, Float
from sqlalchemy.orm import relationship
from scraper.db.base import Base


class Store(Base):
    __tablename__ = "stores"

    id = Column(Integer, primary_key=True, index=True)
    domain = Column(String(255), unique=True, nullable=False, index=True)
    config = Column(JSON, nullable=True)
    last_crawled = Column(DateTime, nullable=True)
    status = Column(String(50), default="pending")

    products = relationship("Product", back_populates="store")


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    store_id = Column(Integer, ForeignKey("stores.id"), nullable=False)
    shopify_id = Column(String(100), nullable=False, index=True)
    handle = Column(String(255), nullable=False, index=True)
    title = Column(String(500), nullable=False)
    vendor = Column(String(255), nullable=True)
    category = Column(String(255), nullable=False, index=True)
    color = Column(String(100), nullable=True)
    gender = Column(String(50), nullable=True)
    fabric = Column(String(50), nullable=True)
    fit = Column(String(50), nullable=True)
    price = Column(Float, nullable=True)
    compare_at_price = Column(Float, nullable=True)
    available = Column(Boolean, default=False)
    images = Column(JSON, nullable=True)
    tags = Column(JSON, nullable=True)
    body_html = Column(Text, nullable=True)
    currency = Column(String(10), nullable=True)
    url = Column(String(500), nullable=True)

    store = relationship("Store", back_populates="products")
    price_history = relationship("PriceHistory", back_populates="product")


class PriceHistory(Base):
    __tablename__ = "price_history"

    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    price = Column(Float, nullable=True)
    compare_at_price = Column(Float, nullable=True)
    available = Column(Boolean, default=False)
    seen_at = Column(DateTime, default=datetime.utcnow)

    product = relationship("Product", back_populates="price_history")
