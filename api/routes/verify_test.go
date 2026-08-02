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
	"time"

	"github.com/gin-gonic/gin"
)

func TestSendVerificationEmail(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:     "Verify User",
		Email:    "verify@example.com",
		Password: "hashedpassword",
		Verified: false,
	}
	db.Create(&u)

	uVerified := models.User{
		Name:     "Verified User",
		Email:    "alreadyverified@example.com",
		Password: "hashedpassword",
		Verified: true,
	}
	db.Create(&uVerified)

	r := gin.New()
	r.POST("/verify/send", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		SendVerificationEmail(ctx)
	})

	t.Run("unauthorized", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/verify/send", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("already verified", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/verify/send", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", uVerified.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/verify/send", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var vt models.VerificationToken
		if err := db.Where("user_id = ?", u.ID).First(&vt).Error; err != nil {
			t.Fatalf("verification token was not created in DB: %v", err)
		}
		if vt.Token == "" {
			t.Errorf("expected non-empty token string")
		}
	})

	t.Run("rate limited", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/verify/send", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusTooManyRequests {
			t.Errorf("expected status 429 on second send, got %d", w.Code)
		}
	})
}

func TestConfirmEmail(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:     "Confirm User",
		Email:    "confirm@example.com",
		Password: "hashedpassword",
		Verified: false,
	}
	db.Create(&u)

	vtValid := models.VerificationToken{
		UserID:    u.ID,
		Token:     "valid_token_123",
		ExpiresAt: time.Now().Add(1 * time.Hour),
	}
	db.Create(&vtValid)

	vtExpired := models.VerificationToken{
		UserID:    u.ID,
		Token:     "expired_token_123",
		ExpiresAt: time.Now().Add(-1 * time.Hour),
	}
	db.Create(&vtExpired)

	r := gin.New()
	r.POST("/verify/confirm", func(ctx *gin.Context) {
		ctx.Set("db", db)
		ConfirmEmail(ctx)
	})

	t.Run("success", func(t *testing.T) {
		body := map[string]string{"token": "valid_token_123"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/verify/confirm", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res struct {
			Access  string `json:"access"`
			Refresh string `json:"refresh"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to decode response: %v", err)
		}
		if res.Access == "" || res.Refresh == "" {
			t.Errorf("expected fresh access and refresh tokens to be returned")
		}

		var updated models.User
		db.First(&updated, u.ID)
		if !updated.Verified {
			t.Errorf("expected user to be verified")
		}

		var count int64
		db.Model(&models.VerificationToken{}).Where("token = ?", "valid_token_123").Count(&count)
		if count != 0 {
			t.Errorf("expected token to be deleted")
		}
	})

	t.Run("expired token", func(t *testing.T) {
		body := map[string]string{"token": "expired_token_123"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/verify/confirm", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("invalid token", func(t *testing.T) {
		body := map[string]string{"token": "non_existent_token"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/verify/confirm", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("invalid input", func(t *testing.T) {
		b, _ := json.Marshal(map[string]string{})

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/verify/confirm", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}
