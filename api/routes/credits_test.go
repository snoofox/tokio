package routes

import (
	"api/testutil"
	"api/models"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestGetCredits(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:  "Credits User",
		Email: "credits@example.com",
	}
	db.Create(&u)

	wlt := models.Wallet{
		UserID:  u.ID,
		Balance: 100.0,
	}
	db.Create(&wlt)

	tx1 := models.Transaction{
		UserID: &u.ID,
		Delta:  100.0,
		Kind:   "grant",
		Ref:    "signup",
	}
	db.Create(&tx1)

	r := gin.New()
	r.GET("/credits", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		GetCredits(ctx)
	})

	t.Run("unauthenticated", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/credits", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("wallet not found", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/credits", nil)
		req.Header.Set("X-Test-UID", "999999")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d", w.Code)
		}

		var res map[string]any
		json.Unmarshal(w.Body.Bytes(), &res)
		if res["balance"].(float64) != 0 {
			t.Errorf("expected balance 0, got %v", res["balance"])
		}
	})

	t.Run("get credits success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/credits", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if res["balance"].(float64) != 100.0 {
			t.Errorf("expected balance 100, got %v", res["balance"])
		}
	})
}

func TestGetPacks(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:     "Pack User",
		Email:    "pack@example.com",
		Currency: "USD",
	}
	db.Create(&u)

	pack := models.Pack{
		Name:     "Starter Pack",
		Credits:  50.0,
		Price:    0.50,
		Currency: "USD",
		Active:   true,
	}
	db.Create(&pack)

	r := gin.New()
	r.GET("/credits/packs", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		GetPacks(ctx)
	})

	t.Run("unauthenticated", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/credits/packs", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("user not found", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/credits/packs", nil)
		req.Header.Set("X-Test-UID", "999999")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected status 404, got %d", w.Code)
		}
	})

	t.Run("get packs success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/credits/packs", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res []models.Pack
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if len(res) == 0 {
			t.Errorf("unexpected empty packs result")
		}
	})
}

func TestPurchasePack(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:  "Purchaser",
		Email: "purchaser@example.com",
	}
	db.Create(&u)

	gID := "com.example.pack1"
	pack := models.Pack{
		Name:     "Google Pack",
		Credits:  100.0,
		Price:    1.00,
		Currency: "USD",
		GoogleID: &gID,
		Active:   true,
	}
	db.Create(&pack)

	r := gin.New()
	r.POST("/credits/purchase", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		PurchasePack(ctx)
	})

	t.Run("invalid body", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/credits/purchase", bytes.NewBufferString("{}"))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("unauthenticated", func(t *testing.T) {
		body := map[string]any{
			"pack_id":        pack.ID,
			"platform":       "google",
			"purchase_token": "token123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/credits/purchase", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("pack not found", func(t *testing.T) {
		body := map[string]any{
			"pack_id":        999999,
			"platform":       "google",
			"purchase_token": "token123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/credits/purchase", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected status 404, got %d", w.Code)
		}
	})

	t.Run("unsupported platform", func(t *testing.T) {
		body := map[string]any{
			"pack_id":        pack.ID,
			"platform":       "unknown",
			"purchase_token": "token123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/credits/purchase", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("apple platform unsupported", func(t *testing.T) {
		body := map[string]any{
			"pack_id":        pack.ID,
			"platform":       "apple",
			"purchase_token": "token123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/credits/purchase", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotImplemented {
			t.Errorf("expected status 501, got %d", w.Code)
		}
	})

	t.Run("google missing parameters", func(t *testing.T) {
		body := map[string]any{
			"pack_id":        pack.ID,
			"platform":       "google",
			"purchase_token": "token123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/credits/purchase", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}
