package admin

import (
	"api/testutil"
	"api/models"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestProductRoutes(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := testutil.SetupRouter(db)

	r.GET("/admin/products", GetProducts)
	r.POST("/admin/products", CreateProduct)
	r.PUT("/admin/products/:id", UpdateProduct)
	r.DELETE("/admin/products/:id", DeleteProduct)

	s := models.Store{Domain: "example.com", Name: "Example Store"}
	db.Create(&s)

	p := models.Product{
		ID:        "p100",
		URL:       "https://example.com/p100",
		Title:     "Sneakers",
		Brand:     "BrandX",
		Price:     99.99,
		Currency:  "USD",
		Category:  "Shoes",
		Status:    "Active",
		Available: true,
		Caption:   "Cool sneakers",
		FetchAt:   time.Now(),
		StoreID:   s.ID,
	}
	db.Omit("ImgEmbedding", "TxtEmbedding").Create(&p)

	t.Run("GetProducts", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/admin/products?search=Sneakers&gender=unisex&status=Active&available=true&has_caption=true&categorized=true", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("GetProducts filters", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/admin/products?deleted=all&exclude=Other&gender=-female&category=-Shirts&status=-Rejected&has_caption=false&categorized=false", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("CreateProduct success", func(t *testing.T) {
		body := map[string]any{
			"id":        "p101",
			"url":       "https://example.com/p101",
			"title":     "Jacket",
			"price":     199.99,
			"currency":  "USD",
			"available": true,
			"tags":      []string{"winter", "warm"},
			"images":    []string{"https://example.com/img1.jpg"},
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/products", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusCreated {
			t.Fatalf("expected 201, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("CreateProduct invalid url", func(t *testing.T) {
		body := map[string]any{
			"id":        "p102",
			"url":       "invalid-url",
			"title":     "Jacket",
			"price":     199.99,
			"currency":  "USD",
			"available": true,
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/products", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("CreateProduct invalid json", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/products", bytes.NewBufferString("invalid json"))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("UpdateProduct success", func(t *testing.T) {
		price := 120.00
		avail := true
		body := map[string]any{
			"title":     "Updated Sneakers",
			"url":       "https://example.com/p100-v2",
			"brand":     "BrandY",
			"price":     price,
			"currency":  "EUR",
			"color":     "Black",
			"fabric":    "Leather",
			"fit":       "Regular",
			"gender":    "Men",
			"category":  "Footwear",
			"status":    "Approved",
			"desc":      "Nice shoes",
			"caption":   "New caption",
			"tags":      []string{"sport"},
			"images":    []string{"https://example.com/img2.jpg"},
			"available": avail,
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/admin/products/p100", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("UpdateProduct action delete", func(t *testing.T) {
		act := "delete"
		body := map[string]any{
			"action": act,
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/admin/products/p100", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("UpdateProduct not found", func(t *testing.T) {
		body := map[string]any{"title": "Non-existent"}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/admin/products/p999", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Fatalf("expected 404, got %d", w.Code)
		}
	})

	t.Run("UpdateProduct invalid json", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/admin/products/p101", bytes.NewBufferString("invalid json"))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("DeleteProduct success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/admin/products/p101", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("DeleteProduct not found", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/admin/products/p999", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Fatalf("expected 404, got %d", w.Code)
		}
	})
}
