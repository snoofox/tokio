package tests

import (
	"api/libs"
	"api/models"
	"api/testutil"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestAdminWorkflowIntegration(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	u := testutil.CreateTestUser(db, "admin@tokio.app", "admin")
	acc, _, _ := libs.GetJwt(&u)

	u2 := testutil.CreateTestUser(db, "nonadmin@tokio.app", "user")
	acc2, _, _ := libs.GetJwt(&u2)

	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodGet, "/admin/products", nil)
	req.Header.Set("Authorization", "Bearer "+acc2)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected forbidden for non-admin, got: %d", w.Code)
	}

	buf, _ := json.Marshal(map[string]string{
		"domain":      "store.tokio.app",
		"name":        "Integration Store",
		"description": "Store description",
	})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/admin/stores", bytes.NewBuffer(buf))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusCreated && w.Code != http.StatusOK {
		t.Fatalf("create store failed: %d", w.Code)
	}

	var storeRes struct {
		Store models.Store `json:"store"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &storeRes); err != nil {
		t.Fatalf("failed to unmarshal store: %v", err)
	}

	buf, _ = json.Marshal(map[string]any{
		"id":          "prod_admin_101",
		"title":       "Admin Test Product",
		"price":       199.99,
		"currency":    "USD",
		"storeId":     storeRes.Store.ID,
		"url":         "https://store.tokio.app/product/101",
		"image":       "https://store.tokio.app/img/101.jpg",
		"description": "Premium test item",
	})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/admin/products", bytes.NewBuffer(buf))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusCreated && w.Code != http.StatusOK {
		t.Fatalf("create product failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/admin/products", bytes.NewBufferString("{bad}"))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid product json, got: %d", w.Code)
	}

	buf, _ = json.Marshal(map[string]any{"price": 179.99})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPatch, "/admin/products/prod_admin_101", bytes.NewBuffer(buf))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("update product failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/admin/products?search=Admin", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("query products failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, "/admin/products/prod_admin_101", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("delete product failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, "/admin/products/does_not_exist", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for non-existent product deletion, got: %d", w.Code)
	}
}
