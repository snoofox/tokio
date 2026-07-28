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

	u := models.User{Name: "Wardrobe User", Email: "wardrobe@tokio.app", Verified: true, Role: "user"}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("create user failed: %v", err)
	}
	acc, _, _ := libs.GetJwt(&u)

	st := models.Store{Domain: "tokio-shop.com", Name: "Tokio Shop"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("create store failed: %v", err)
	}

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

	// 1. Search products
	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodGet, "/search?category=Outerwear", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("search failed: %d", w.Code)
	}

	// 2. Add item to wardrobe
	wardrobeBody, _ := json.Marshal(map[string]any{
		"title":    "Vintage Denim Jacket",
		"image":    "https://example.com/img1.jpg",
		"category": "Outerwear",
	})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/wardrobe", bytes.NewBuffer(wardrobeBody))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("add wardrobe item failed: %d: %s", w.Code, w.Body.String())
	}

	var addedItem map[string]any
	json.Unmarshal(w.Body.Bytes(), &addedItem)
	var itemID uint
	if val, ok := addedItem["ID"].(float64); ok {
		itemID = uint(val)
	} else if val, ok := addedItem["id"].(float64); ok {
		itemID = uint(val)
	}

	// 3. Fetch wardrobe items
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/wardrobe", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get wardrobe items failed: %d", w.Code)
	}

	// 4. Get similar products to prod_w1
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/product/prod_w1/similar", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get similar products failed: %d", w.Code)
	}

	// 5. Delete item from wardrobe
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, fmt.Sprintf("/wardrobe/%d", itemID), nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("delete wardrobe item failed: %d", w.Code)
	}
}
