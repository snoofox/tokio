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

func TestPaymentAndCreditRoutes(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := testutil.SetupRouter(db)

	r.GET("/admin/payments", GetPaymentHistory)
	r.GET("/admin/credits/analytics", GetCreditAnalytics)
	r.GET("/admin/credits/transactions", GetCreditTransactions)
	r.POST("/admin/credits/grant", GrantCredits)

	u := models.User{Name: "PayUser", Email: "pay_admin_unique@example.com"}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	p := models.Pack{Name: "Credit Pack", Credits: 50, Price: 0.50}
	db.Create(&p)

	ph := models.PaymentHistory{
		UserID:   &u.ID,
		PackID:   &p.ID,
		Amount:   0.50,
		Currency: "USD",
		Status:   "succeeded",
		Platform: "stripe",
	}
	db.Create(&ph)

	wal := models.Wallet{UserID: u.ID, Balance: 100}
	db.Create(&wal)

	tx1 := models.Transaction{UserID: &u.ID, Delta: 50, Kind: "purchase", Ref: "ref1"}
	tx2 := models.Transaction{UserID: &u.ID, Delta: -10, Kind: "spend", Ref: "ref2"}
	db.Create(&tx1)
	db.Create(&tx2)

	t.Run("GetPaymentHistory", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/admin/payments?userId="+strconv.Itoa(int(u.ID))+"&status=succeeded", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("GetCreditAnalytics", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/admin/credits/analytics", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("GetCreditTransactions", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/admin/credits/transactions", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("GrantCredits success", func(t *testing.T) {
		body := map[string]any{
			"user_id": u.ID,
			"amount":  25.0,
			"note":    "test grant",
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/credits/grant", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("GrantCredits default note", func(t *testing.T) {
		body := map[string]any{
			"user_id": u.ID,
			"amount":  10.0,
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/credits/grant", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("GrantCredits zero amount", func(t *testing.T) {
		body := map[string]any{
			"user_id": u.ID,
			"amount":  0,
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/credits/grant", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("GrantCredits invalid json", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/credits/grant", bytes.NewBufferString("invalid json"))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})
}
