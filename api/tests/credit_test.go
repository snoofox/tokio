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

func TestCommerceAndCreditsIntegration(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	f := models.Feature{Key: "price_alert", Name: "Price Alert", CostPerUse: 1.0, Active: true}
	db.Create(&f)

	u := models.User{Name: "Commerce User", Email: "commerce@tokio.app", Verified: true, Role: "user"}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("create user failed: %v", err)
	}
	acc, _, _ := libs.GetJwt(&u)

	st := models.Store{Domain: "commerce-store.com", Name: "Commerce Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("create store failed: %v", err)
	}

	v := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "prod_100",
		Title:        "Integration Jacket",
		Price:        150.00,
		Currency:     "USD",
		URL:          "https://example.com/prod_100",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: v,
		TxtEmbedding: v,
	}
	if err := db.Create(&p).Error; err != nil {
		t.Fatalf("create product failed: %v", err)
	}

	if err := libs.Grant(db, u.ID, 10.0, "grant", "test_bonus"); err != nil {
		t.Fatalf("grant credits failed: %v", err)
	}

	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodGet, "/credits", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get credits failed: %d", w.Code)
	}

	buf, _ := json.Marshal(map[string]float64{"target_price": 120.00})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/product/prod_100/alert", bytes.NewBuffer(buf))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK && w.Code != http.StatusCreated {
		t.Fatalf("create alert failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/alerts", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get alerts failed: %d", w.Code)
	}

	var res struct {
		Alerts []models.PriceAlert `json:"alerts"`
	}
	json.Unmarshal(w.Body.Bytes(), &res)
	if len(res.Alerts) == 0 {
		t.Fatal("expected price alert")
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, fmt.Sprintf("/alerts/%d", res.Alerts[0].ID), nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("delete alert failed: %d", w.Code)
	}
}
