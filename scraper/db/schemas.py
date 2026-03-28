from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class StoreConfig(BaseModel):
    color_option: Optional[str] = Field(default=None, pattern="^option[123]$")
    size_option: Optional[str] = Field(default=None, pattern="^option[123]$")
    currency: Optional[str] = Field(default=None, pattern="^INR$|^USD$|^GBP$")


class StoreCreate(BaseModel):
    domain: str
    config: Optional[StoreConfig] = None
    status: str = "pending"


class StoreResponse(BaseModel):
    id: int
    domain: str
    config: Optional[StoreConfig] = None
    last_crawled: Optional[datetime] = None
    status: str
    crawl_interval: int = 7200
    scraper_type: str = "shopify"

    class Config:
        from_attributes = True


class ProductCreate(BaseModel):
    id: str
    url: str
    title: str
    brand: Optional[str] = None
    category: str
    color: Optional[str] = None
    gender: Optional[str] = None
    price: float
    compare_at_price: Optional[float] = None
    available: bool = False
    images: Optional[List[str]] = None
    tags: Optional[List[str]] = None
    desc: Optional[str] = None


class ProductResponse(BaseModel):
    id: str
    url: str
    title: str
    brand: Optional[str] = None
    category: str
    color: Optional[str] = None
    gender: Optional[str] = None
    price: float
    compare_at_price: Optional[float] = None
    available: bool
    images: Optional[List[str]] = None
    tags: Optional[List[str]] = None
    desc: Optional[str] = None

    class Config:
        from_attributes = True


class PriceHistoryCreate(BaseModel):
    product_id: str
    price: float
    compare_at_price: Optional[float] = None
    available: bool = False


class PriceHistoryResponse(BaseModel):
    id: int
    product_id: str
    price: float
    compare_at_price: Optional[float] = None
    available: bool
    seen_at: datetime

    class Config:
        from_attributes = True
