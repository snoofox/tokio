package tests

import (
	"api/libs"
	"api/models"
	"api/testutil"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestWardrobeAndSearchIntegration(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	u := testutil.CreateTestUser(db, "wardrobe@tokio.app", "user")
	acc, _, _ := libs.GetJwt(&u)

	db.Create(&models.Feature{Key: "wardrobe_item", Name: "Wardrobe Item", CostPerUse: 1.0, Active: true})
	if err := libs.Grant(db, u.ID, 10.0, "grant", "test_bonus"); err != nil {
		t.Fatalf("grant credits failed: %v", err)
	}

	st := testutil.CreateTestStore(db, "tokio-shop.com")

	vec := testutil.ZeroEmbedding()
	p1 := models.Product{
		ID:           "prod_w1",
		Title:        "Vintage Denim Jacket",
		Price:        120.00,
		Currency:     "USD",
		Category:     "Outerwear",
		Gender:       "all",
		Status:       "Published",
		URL:          "https://example.com/prod_w1",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	p2 := models.Product{
		ID:           "prod_w2",
		Title:        "Casual Leather Jacket",
		Price:        220.00,
		Currency:     "USD",
		Category:     "Outerwear",
		Gender:       "all",
		Status:       "Published",
		URL:          "https://example.com/prod_w2",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	db.Create(&p1)
	db.Create(&p2)

	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodGet, "/search?category=Outerwear", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("search failed: %d", w.Code)
	}

	wardrobeBody, _ := json.Marshal(map[string]any{
		"title":    "Vintage Denim Jacket",
		"image":    "https://example.com/img1.jpg",
		"category": "Outerwear",
	})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/wardrobe", bytes.NewBufferString("{bad}"))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid wardrobe item json, got: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/wardrobe", bytes.NewBuffer(wardrobeBody))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("add wardrobe item failed: %d: %s", w.Code, w.Body.String())
	}

	var addedItem struct {
		ID uint `json:"id"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &addedItem); err != nil {
		t.Fatalf("failed to unmarshal added item: %v", err)
	}
	itemID := addedItem.ID

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/wardrobe", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get wardrobe items failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/product/prod_w1/similar", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get similar products failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, fmt.Sprintf("/wardrobe/%d", itemID), nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("delete wardrobe item failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, "/wardrobe/999999", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for deleting non-existent wardrobe item, got: %d", w.Code)
	}
}
