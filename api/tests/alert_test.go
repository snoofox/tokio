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

func TestAlertAndHistoryIntegration(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	f := models.Feature{Key: "price_alert", Name: "Price Alert", CostPerUse: 1.0, Active: true}
	db.Create(&f)

	u := testutil.CreateTestUser(db, "alert_integration@tokio.app", "user")
	acc, _, _ := libs.GetJwt(&u)

	st := testutil.CreateTestStore(db, "alert-shop.com")
	p := testutil.CreateTestProduct(db, st.ID, "prod_alert_1")

	ph := models.PriceHistory{
		ProductID: p.ID,
		Price:     299.99,
		SeenAt:    time.Now(),
	}
	db.Create(&ph)

	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodGet, "/product/prod_alert_1/price-history", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get price history failed: %d", w.Code)
	}

	alertPayload, _ := json.Marshal(map[string]float64{
		"target_price": 250.00,
	})

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/product/prod_alert_1/alert", bytes.NewBuffer(alertPayload))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code == http.StatusOK || w.Code == http.StatusCreated {
		t.Fatalf("expected failure when creating alert without funds")
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/product/prod_alert_1/alert", bytes.NewBufferString("{bad}"))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid json, got: %d", w.Code)
	}

	if err := libs.Grant(db, u.ID, 15.0, "grant", "alert_test_funds"); err != nil {
		t.Fatalf("grant funds failed: %v", err)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/product/prod_alert_1/alert", bytes.NewBuffer(alertPayload))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("create price alert failed: %d: %s", w.Code, w.Body.String())
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/product/prod_alert_1/alert", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get product alert status failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/alerts", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get user price alerts failed: %d", w.Code)
	}

	var alertList struct {
		Alerts []struct {
			ID uint `json:"id"`
		} `json:"alerts"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &alertList); err != nil {
		t.Fatalf("failed to unmarshal alerts: %v", err)
	}
	if len(alertList.Alerts) == 0 {
		t.Fatalf("expected at least 1 alert in list")
	}
	alertID := alertList.Alerts[0].ID

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, fmt.Sprintf("/alerts/%d", alertID), nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("delete price alert failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, "/alerts/999999", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for deleting non-existent alert, got: %d", w.Code)
	}
}
