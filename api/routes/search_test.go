package routes

import (
	"api/models"
	"api/testutil"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestSearch(t *testing.T) {
	db := testutil.SetupTestDB(t)

	st := models.Store{Domain: "search-store.com", Name: "Search Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("failed to create store: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	avgP := 100.0
	p1 := models.Product{
		ID:           "search-prod-1",
		Title:        "Blue Denim Jacket",
		Brand:        "DenimCo",
		Price:        79.99,
		AvgPrice:     &avgP,
		Currency:     "USD",
		Category:     "Jackets",
		Gender:       "men",
		Color:        "blue",
		Fabric:       "cotton",
		Status:       "Published",
		URL:          "http://example.com/s1",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	p2 := models.Product{
		ID:           "search-prod-2",
		Title:        "Red Silk Dress",
		Brand:        "SilkCo",
		Price:        120.00,
		Currency:     "USD",
		Category:     "Dresses",
		Gender:       "women",
		Color:        "red",
		Fabric:       "silk",
		Status:       "Published",
		URL:          "http://example.com/s2",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}

	db.Create(&p1)
	db.Create(&p2)

	r := gin.New()
	r.GET("/search", func(ctx *gin.Context) {
		ctx.Set("db", db)
		Search(ctx)
	})

	t.Run("default search list", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/search", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if prods, ok := res["products"].([]any); !ok || len(prods) < 2 {
			t.Errorf("expected at least 2 products in search results")
		}
	})

	t.Run("category and gender filter", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/search?category=Jackets&gender=men", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("price range and sorting", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/search?min_price=50&max_price=100&sort=price_asc", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("sale filter", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/search?sale=true", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("pagination limits", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/search?page=100", nil) // page capped at 50
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("invalid non-numeric prices and negative page", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/search?min_price=invalid&max_price=abc&page=-10", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("unexpected query params and wrong order", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/search?unknown_flag=true&sort=unknown_sort&sale=not_a_bool&min_price=-50", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})
}
