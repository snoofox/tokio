package admin

import (
	"api/testutil"
	"api/models"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
)

func TestPacksRoutes(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := testutil.SetupRouter(db)

	r.GET("/admin/packs", GetPacks)
	r.POST("/admin/packs", CreatePack)
	r.PUT("/admin/packs/:id", UpdatePack)
	r.DELETE("/admin/packs/:id", DeletePack)

	p := models.Pack{Name: "Starter Pack", Credits: 100, Price: 9.99, Currency: "USD", Active: true}
	db.Create(&p)

	t.Run("GetPacks", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/admin/packs?search=Starter&active=true", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("CreatePack success", func(t *testing.T) {
		act := true
		body := map[string]any{
			"name":     "Pro Pack",
			"credits":  500.0,
			"price":    39.99,
			"currency": "EUR",
			"appleId":  "com.example.pro",
			"googleId": "com.example.pro.g",
			"active":   &act,
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/packs", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusCreated {
			t.Fatalf("expected 201, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("CreatePack default currency", func(t *testing.T) {
		body := map[string]any{
			"name":    "Basic Pack",
			"credits": 50.0,
			"price":   4.99,
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/packs", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusCreated {
			t.Fatalf("expected 201, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("CreatePack invalid input", func(t *testing.T) {
		body := map[string]any{"name": "Missing credits and price"}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/packs", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("UpdatePack success", func(t *testing.T) {
		creds := 150.0
		price := 12.99
		act := false
		body := map[string]any{
			"name":     "Starter Pack Deluxe",
			"credits":  &creds,
			"price":    &price,
			"currency": "USD",
			"appleId":  "com.example.starter.app",
			"googleId": "com.example.starter.goog",
			"active":   &act,
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/admin/packs/"+strconv.Itoa(int(p.ID)), bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("UpdatePack invalid id", func(t *testing.T) {
		body := map[string]any{"name": "Pack"}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/admin/packs/invalid", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("UpdatePack not found", func(t *testing.T) {
		body := map[string]any{"name": "Pack"}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/admin/packs/99999", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Fatalf("expected 404, got %d", w.Code)
		}
	})

	t.Run("UpdatePack invalid json", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/admin/packs/"+strconv.Itoa(int(p.ID)), bytes.NewBufferString("invalid json"))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("DeletePack invalid id", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/admin/packs/invalid", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("DeletePack not found", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/admin/packs/99999", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Fatalf("expected 404, got %d", w.Code)
		}
	})

	t.Run("DeletePack success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/admin/packs/"+strconv.Itoa(int(p.ID)), nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})
}
