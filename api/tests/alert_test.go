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

	u := models.User{Name: "Alert User", Email: "alert_integration@tokio.app", Verified: true, Role: "user"}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("create user failed: %v", err)
	}
	acc, _, _ := libs.GetJwt(&u)

	st := models.Store{Domain: "alert-shop.com", Name: "Alert Shop"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("create store failed: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "prod_alert_1",
		Title:        "Smart Watch",
		Price:        299.99,
		Currency:     "USD",
		URL:          "https://example.com/watch",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	if err := db.Create(&p).Error; err != nil {
		t.Fatalf("create product failed: %v", err)
	}

	// Grant wallet balance for feature usage
	if err := libs.Grant(db, u.ID, 15.0, "grant", "alert_test_funds"); err != nil {
		t.Fatalf("grant funds failed: %v", err)
	}

	ph := models.PriceHistory{
		ProductID: p.ID,
		Price:     299.99,
		SeenAt:    time.Now(),
	}
	db.Create(&ph)

	// 1. Fetch product price history
	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodGet, "/product/prod_alert_1/price-history", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get price history failed: %d", w.Code)
	}

	// 2. Create price alert
	alertPayload, _ := json.Marshal(map[string]float64{
		"target_price": 250.00,
	})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/product/prod_alert_1/alert", bytes.NewBuffer(alertPayload))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("create price alert failed: %d: %s", w.Code, w.Body.String())
	}

	// 3. Fetch product alert status
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/product/prod_alert_1/alert", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get product alert status failed: %d", w.Code)
	}

	// 4. Fetch all user price alerts
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/alerts", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get user price alerts failed: %d", w.Code)
	}

	var alertList map[string]any
	json.Unmarshal(w.Body.Bytes(), &alertList)
	alertsArr, _ := alertList["alerts"].([]any)
	if len(alertsArr) == 0 {
		t.Fatalf("expected at least 1 alert in list")
	}
	alertObj := alertsArr[0].(map[string]any)
	var alertID uint
	if idVal, ok := alertObj["ID"].(float64); ok {
		alertID = uint(idVal)
	} else if idVal, ok := alertObj["id"].(float64); ok {
		alertID = uint(idVal)
	}

	// 5. Delete price alert
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, fmt.Sprintf("/alerts/%d", alertID), nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("delete price alert failed: %d", w.Code)
	}
}
