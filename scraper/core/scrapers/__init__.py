# Maps stores.scraper_type -> scraper module.
# Each module must expose: crawl(client, url, cfg, domain, cached_cats) and store_url(domain).
from scraper.core.scrapers import shopify

REGISTRY: dict[str, object] = {
    "shopify": shopify,
}
