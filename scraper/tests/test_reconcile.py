from scraper.db.reconcile import reconcile


class FakeResult:
    def __init__(self, rows=None, rowcount=0):
        self._rows = rows if rows is not None else []
        self.rowcount = rowcount

    def fetchone(self):
        return self._rows[0] if self._rows else None

    def fetchall(self):
        return self._rows


class FakeDB:
    def __init__(self, store_row, product_rows):
        self.store_row = store_row
        self.product_rows = product_rows
        self.calls = []
        self.committed = False

    def execute(self, sql, params=None):
        s = str(sql)
        self.calls.append((s, params))
        if "FROM stores" in s:
            return FakeResult(self.store_row)
        if "UPDATE products" in s:
            return FakeResult(rowcount=1)
        return FakeResult(self.product_rows)

    def commit(self):
        self.committed = True


def test_reconcile_deletes_only_missing_handles():
    db = FakeDB(
        store_row=[(5,)],
        product_rows=[
            (1, "https://shop.com/products/alive"),
            (2, "https://shop.com/products/dead"),
            (3, "https://shop.com/products/alive2/"),
            (4, "https://shop.com/collections/not-a-product"),
            (5, "https://shop.com/products/alive?tracking=1"),
        ],
    )
    deleted = reconcile(db, "shop.com", {"alive", "alive2"})
    assert deleted == 1
    assert db.committed is True
    # only the "dead" product should be soft-deleted
    assert db.calls[-1][1]["pid"] == 2
    update_pids = [p["pid"] for s, p in db.calls if "UPDATE products" in s]
    assert update_pids == [2]


def test_reconcile_matches_domain_lowercased():
    db = FakeDB(store_row=[(7,)], product_rows=[])
    reconcile(db, "Shop.Example.COM", {"x"})
    store_sql, store_params = db.calls[0]
    assert "LOWER(domain)" in store_sql
    assert store_params == {"d": "shop.example.com"}


def test_reconcile_empty_alive_handles_skips_mass_delete():
    # An empty source of truth must never delete everything.
    db = FakeDB(store_row=[(5,)], product_rows=[(1, "https://shop.com/products/x")])
    assert reconcile(db, "shop.com", set()) == 0
    assert db.calls == []
    assert db.committed is False


def test_reconcile_no_store_returns_zero():
    db = FakeDB(store_row=None, product_rows=[])
    assert reconcile(db, "shop.com", {"alive"}) == 0
    assert db.committed is False
