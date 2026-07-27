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

func TestSimilarProducts(t *testing.T) {
	db := testutil.SetupTestDB(t)

	st := models.Store{Domain: "similar-store.com", Name: "Similar Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("failed to create store: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	p1 := models.Product{
		ID:           "sim-prod-1",
		Title:        "Base Product",
		Price:        50.0,
		Currency:     "USD",
		Category:     "Shoes",
		Status:       "Published",
		URL:          "http://example.com/sim1",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	p2 := models.Product{
		ID:           "sim-prod-2",
		Title:        "Similar Shoe Product",
		Price:        60.0,
		Currency:     "USD",
		Category:     "Shoes",
		Status:       "Published",
		URL:          "http://example.com/sim2",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	p3 := models.Product{
		ID:        "sim-prod-3",
		Title:     "No Vector Product",
		Price:     30.0,
		Currency:  "USD",
		URL:       "http://example.com/sim3",
		Available: true,
		FetchAt:   time.Now(),
		StoreID:   st.ID,
	}

	db.Create(&p1)
	db.Create(&p2)
	db.Create(&p3)

	r := gin.New()
	r.GET("/product/:id/similar", func(ctx *gin.Context) {
		ctx.Set("db", db)
		SimilarProducts(ctx)
	})

	t.Run("product not found", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/product/non-existent/similar", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected 404, got %d", w.Code)
		}
	})

	t.Run("dense vector missing", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/product/sim-prod-3/similar", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected 404, got %d", w.Code)
		}
	})

	t.Run("similar products success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/product/sim-prod-1/similar?category=Shoes", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse json: %v", err)
		}
		if prods, ok := res["products"].([]any); !ok || len(prods) == 0 {
			t.Errorf("expected at least 1 similar product")
		}
	})
}
