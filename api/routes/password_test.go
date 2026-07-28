package routes

import (
	"api/testutil"
	"api/models"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

func TestForgotPassword(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:     "Forgot User",
		Email:    "forgot@example.com",
		Password: "oldhashedpassword",
	}
	db.Create(&u)

	r := gin.New()
	r.POST("/forgot-password", func(ctx *gin.Context) {
		ctx.Set("db", db)
		ForgotPassword(ctx)
	})

	t.Run("existing user", func(t *testing.T) {
		body := map[string]string{"email": "forgot@example.com"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/forgot-password", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var pt models.PasswordResetToken
		if err := db.Where("user_id = ?", u.ID).First(&pt).Error; err != nil {
			t.Fatalf("password reset token not created in DB: %v", err)
		}
		if len(pt.OTP) != 6 {
			t.Errorf("expected 6-digit OTP, got %q", pt.OTP)
		}
	})

	t.Run("non existing user", func(t *testing.T) {
		body := map[string]string{"email": "nobodyforgot@example.com"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/forgot-password", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Errorf("expected status 200 for non-existent user, got %d", w.Code)
		}
	})

	t.Run("invalid input", func(t *testing.T) {
		body := map[string]string{"email": "not-an-email"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/forgot-password", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("malformed json body", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/forgot-password", bytes.NewBufferString(`{invalid json`))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}

func TestResetPassword(t *testing.T) {
	db := testutil.SetupTestDB(t)

	hash, _ := bcrypt.GenerateFromPassword([]byte("oldpassword123"), bcrypt.DefaultCost)
	u := models.User{
		Name:     "Reset User",
		Email:    "reset@example.com",
		Password: string(hash),
	}
	db.Create(&u)

	ptValid := models.PasswordResetToken{
		UserID:    u.ID,
		OTP:       "123456",
		ExpiresAt: time.Now().Add(15 * time.Minute),
	}
	db.Create(&ptValid)

	ptExpired := models.PasswordResetToken{
		UserID:    u.ID,
		OTP:       "654321",
		ExpiresAt: time.Now().Add(-15 * time.Minute),
	}
	db.Create(&ptExpired)

	r := gin.New()
	r.POST("/reset-password", func(ctx *gin.Context) {
		ctx.Set("db", db)
		ResetPassword(ctx)
	})

	t.Run("success", func(t *testing.T) {
		body := map[string]string{
			"email":    "reset@example.com",
			"otp":      "123456",
			"password": "newpassword123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/reset-password", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var updated models.User
		db.First(&updated, u.ID)
		if err := bcrypt.CompareHashAndPassword([]byte(updated.Password), []byte("newpassword123")); err != nil {
			t.Errorf("password was not updated correctly: %v", err)
		}

		var count int64
		db.Model(&models.PasswordResetToken{}).Where("otp = ?", "123456").Count(&count)
		if count != 0 {
			t.Errorf("expected reset token to be deleted")
		}
	})

	t.Run("invalid otp", func(t *testing.T) {
		body := map[string]string{
			"email":    "reset@example.com",
			"otp":      "999999",
			"password": "newpassword123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/reset-password", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("expired otp", func(t *testing.T) {
		body := map[string]string{
			"email":    "reset@example.com",
			"otp":      "654321",
			"password": "newpassword123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/reset-password", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("invalid input", func(t *testing.T) {
		body := map[string]string{
			"email":    "reset@example.com",
			"otp":      "123", // invalid len
			"password": "short", // invalid min
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/reset-password", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}
