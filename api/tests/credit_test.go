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
)

func TestCommerceAndCreditsIntegration(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	f := models.Feature{Key: "price_alert", Name: "Price Alert", CostPerUse: 1.0, Active: true}
	db.Create(&f)

	u := testutil.CreateTestUser(db, "commerce@tokio.app", "user")
	acc, _, _ := libs.GetJwt(&u)

	st := testutil.CreateTestStore(db, "commerce-store.com")
	_ = testutil.CreateTestProduct(db, st.ID, "prod_100")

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
	if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
		t.Fatalf("failed to unmarshal alerts: %v", err)
	}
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
