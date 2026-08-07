import asyncio

from scraper.core.discovery import (
    _handles,
    _locs,
    discover_alive_handles,
)


def _run(coro):
    return asyncio.run(coro)


# ---- pure sitemap parsing helpers ----


def test_locs_parses_namespaced_index():
    xml = """<?xml version="1.0" encoding="UTF-8"?>
    <sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <sitemap><loc>https://shop.com/sitemap_products_1.xml</loc></sitemap>
      <sitemap><loc>https://shop.com/sitemap_collections_1.xml</loc></sitemap>
    </sitemapindex>"""
    locs = _locs(xml)
    assert locs is not None
    assert "https://shop.com/sitemap_products_1.xml" in locs
    assert "https://shop.com/sitemap_collections_1.xml" in locs


def test_handles_extracts_product_handles_only():
    xml = """<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <url><loc>https://shop.com/products/red-shirt</loc></url>
      <url><loc>https://shop.com/products/blue-shirt/</loc></url>
      <url><loc>https://shop.com/products/jeans?utm=x</loc></url>
      <url><loc>https://shop.com/collections/all</loc></url>
      <url><loc>https://shop.com/pages/about</loc></url>
    </urlset>"""
    assert _handles(xml) == {"red-shirt", "blue-shirt", "jeans"}


def test_handles_unquotes_escaped_handles():
    xml = "<urlset><url><loc>https://shop.com/products/caf%C3%A9</loc></url></urlset>"
    assert _handles(xml) == {"café"}


def test_locs_parse_error_returns_none():
    # Malformed XML -> None (not []), so callers know the sitemap is untrusted.
    assert _locs("<urlset><loc>unclosed</urlset>") is None
    assert _handles("<urlset><loc>unclosed</urlset>") is None


def test_handles_empty_valid_sitemap_is_empty_set():
    assert _handles("<urlset/>") == set()


# ---- discover_alive_handles with a fake AsyncSession ----


class FakeResponse:
    def __init__(self, text):
        self.text = text

    def raise_for_status(self):
        return None


class FakeClient:
    def __init__(self, pages):
        self.pages = pages

    async def get(self, url):
        return FakeResponse(self.pages.get(url, ""))


class FakeAsyncSession:
    def __init__(self, pages, **_):
        self.pages = pages

    async def __aenter__(self):
        return FakeClient(self.pages)

    async def __aexit__(self, *exc):
        return False


def _patch_session(monkeypatch, pages):
    monkeypatch.setattr(
        "scraper.core.discovery.cffi_requests.AsyncSession",
        lambda **kw: FakeAsyncSession(pages, **kw),
    )


def test_discover_index_with_children(monkeypatch):
    root = """<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <sitemap><loc>https://shop.com/sitemap_products_1.xml</loc></sitemap>
      <sitemap><loc>https://shop.com/sitemap_products_2.xml</loc></sitemap>
      <sitemap><loc>https://shop.com/sitemap_collections_1.xml</loc></sitemap>
      <sitemap><loc>https://shop.com/products/indexed-direct</loc></sitemap>
    </sitemapindex>"""
    p1 = "<urlset><url><loc>https://shop.com/products/a</loc></url></urlset>"
    p2 = "<urlset><url><loc>https://shop.com/products/b</loc></url></urlset>"
    pages = {
        "https://shop.com/sitemap.xml": root,
        "https://shop.com/sitemap_products_1.xml": p1,
        "https://shop.com/sitemap_products_2.xml": p2,
    }
    _patch_session(monkeypatch, pages)
    assert _run(discover_alive_handles("shop.com")) == {"indexed-direct", "a", "b"}


def test_discover_unparseable_root_returns_none(monkeypatch):
    _patch_session(monkeypatch, {"https://shop.com/sitemap.xml": "<html>gate</html>"})
    # Never a bogus empty set -> reconcile must be skipped.
    assert _run(discover_alive_handles("shop.com")) is None


def test_discover_empty_valid_sitemap_returns_none(monkeypatch):
    _patch_session(monkeypatch, {"https://shop.com/sitemap.xml": "<urlset/>"})
    assert _run(discover_alive_handles("shop.com")) is None


def test_discover_partial_child_failure_returns_none(monkeypatch):
    root = """<sitemapindex>
      <sitemap><loc>https://shop.com/sitemap_products_1.xml</loc></sitemap>
      <sitemap><loc>https://shop.com/sitemap_products_2.xml</loc></sitemap>
    </sitemapindex>"""
    pages = {
        "https://shop.com/sitemap.xml": root,
        "https://shop.com/sitemap_products_1.xml": (
            "<urlset><url><loc>https://shop.com/products/a</loc></url></urlset>"
        ),
        # deliberately not parseable
        "https://shop.com/sitemap_products_2.xml": "<urlset><loc>oops</urlset>",
    }
    _patch_session(monkeypatch, pages)
    # Partial data must not be trusted (would falsely delete products in p2).
    assert _run(discover_alive_handles("shop.com")) is None


def test_discover_empty_child_aborts(monkeypatch):
    # A child that parses but has no product locs would silently drop those
    # products -> false delete. Discovery must fail closed instead.
    root = """<sitemapindex>
      <sitemap><loc>https://shop.com/sitemap_products_1.xml</loc></sitemap>
      <sitemap><loc>https://shop.com/sitemap_products_2.xml</loc></sitemap>
    </sitemapindex>"""
    pages = {
        "https://shop.com/sitemap.xml": root,
        "https://shop.com/sitemap_products_1.xml": (
            "<urlset><url><loc>https://shop.com/products/a</loc></url></urlset>"
        ),
        "https://shop.com/sitemap_products_2.xml": "<urlset/>",
    }
    _patch_session(monkeypatch, pages)
    assert _run(discover_alive_handles("shop.com")) is None


def test_discover_direct_product_sitemap(monkeypatch):
    # Root is itself the product sitemap (no index).
    direct = """<urlset>
      <url><loc>https://shop.com/products/a</loc></url>
      <url><loc>https://shop.com/products/b</loc></url>
    </urlset>"""
    _patch_session(monkeypatch, {"https://shop.com/sitemap.xml": direct})
    assert _run(discover_alive_handles("shop.com")) == {"a", "b"}
