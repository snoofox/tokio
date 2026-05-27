from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class StoreConfig(BaseModel):
    color_option: str | None = Field(default=None, pattern="^option[123]$")
    size_option: str | None = Field(default=None, pattern="^option[123]$")
    currency: str | None = Field(default=None, pattern="^INR$|^USD$|^GBP$")
    gender_field: str | None = None
    default_gender: str | None = None
    fit_field: str | None = None
    fabric_field: str | None = None
    category_field: str | None = None
    swap_vendor_title: bool = False
    region: str | None = None
    crawl_url: str | None = None


class StoreCreate(BaseModel):
    domain: str
    config: StoreConfig | None = None
    status: str = "pending"


class StoreResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    domain: str
    config: StoreConfig | None = None
    last_crawled: datetime | None = None
    status: str
    crawl_interval: int = 7200
    scraper_type: str = "shopify"


class ProductCreate(BaseModel):
    id: str
    url: str
    title: str
    brand: str | None = None
    category: str
    color: str | None = None
    gender: str | None = None
    price: float
    compare_at_price: float | None = None
    available: bool = False
    images: list[str] | None = None
    tags: list[str] | None = None
    desc: str | None = None


class ProductResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    url: str
    title: str
    brand: str | None = None
    category: str
    color: str | None = None
    gender: str | None = None
    price: float
    compare_at_price: float | None = None
    available: bool
    images: list[str] | None = None
    tags: list[str] | None = None
    desc: str | None = None


class PriceHistoryCreate(BaseModel):
    product_id: str
    price: float
    compare_at_price: float | None = None
    available: bool = False


class PriceHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: str
    price: float
    compare_at_price: float | None = None
    available: bool
    seen_at: datetime
