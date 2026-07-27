package admin

import (
	"api/models"
	"api/testutil"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestScraperStoreRoutes(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := testutil.SetupRouter(db)

	r.GET("/admin/scraper-stores", GetScraperStores)
	r.GET("/admin/scraper-stores/:id", GetScraperStore)
	r.POST("/admin/scraper-stores", CreateScraperStore)
	r.PUT("/admin/scraper-stores/:id", UpdateScraperStore)
	r.DELETE("/admin/scraper-stores/:id", DeleteScraperStore)
	r.POST("/admin/scraper-stores/:id/crawl", CrawlScraperStoreNow)

	ss := models.ScraperStore{
		Domain:        "scraper-example.com",
		Status:        "completed",
		CrawlInterval: 3600,
		ScraperType:   "shopify",
	}
	if err := db.Create(&ss).Error; err != nil {
		t.Fatalf("failed to create scraper store: %v", err)
	}

	t.Run("GetScraperStores", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/admin/scraper-stores?search=scraper", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("GetScraperStore success and not found", func(t *testing.T) {
		w1 := httptest.NewRecorder()
		req1, _ := http.NewRequest("GET", fmt.Sprintf("/admin/scraper-stores/%d", ss.ID), nil)
		r.ServeHTTP(w1, req1)
		if w1.Code != http.StatusOK {
			t.Errorf("expected 200, got %d", w1.Code)
		}

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("GET", "/admin/scraper-stores/99999", nil)
		r.ServeHTTP(w2, req2)
		if w2.Code != http.StatusNotFound {
			t.Errorf("expected 404, got %d", w2.Code)
		}
	})

	t.Run("CreateScraperStore", func(t *testing.T) {
		body := map[string]any{
			"domain": "new-scraper.com",
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/scraper-stores", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusCreated {
			t.Fatalf("expected 201, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("UpdateScraperStore and CrawlNow", func(t *testing.T) {
		status := "active"
		body := map[string]any{
			"status": status,
		}
		b, _ := json.Marshal(body)
		w1 := httptest.NewRecorder()
		req1, _ := http.NewRequest("PUT", fmt.Sprintf("/admin/scraper-stores/%d", ss.ID), bytes.NewBuffer(b))
		req1.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w1, req1)

		if w1.Code != http.StatusOK {
			t.Errorf("expected 200, got %d", w1.Code)
		}

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", fmt.Sprintf("/admin/scraper-stores/%d/crawl", ss.ID), nil)
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusOK {
			t.Errorf("expected 200, got %d", w2.Code)
		}
	})

	t.Run("DeleteScraperStore", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", fmt.Sprintf("/admin/scraper-stores/%d", ss.ID), nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Errorf("expected 200, got %d", w.Code)
		}
	})
}
