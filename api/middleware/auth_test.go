package middleware

import (
	"api/config"
	"api/libs"
	"api/models"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/gin-gonic/gin"
)

func initConfig() {
	envVars := map[string]string{
		"DATABASE_URL":             "postgres://user:pass@localhost:5432/db",
		"JWT_SECRET":               "secretkey123456789012345678901234567890",
		"S3_ENDPOINT":              "localhost:9000",
		"S3_ACCESS_KEY":            "access",
		"S3_SECRET_KEY":            "secret",
		"S3_BUCKET":                "bucket",
		"S3_PUBLIC_URL":            "http://localhost:9000/bucket",
		"FIREBASE_SERVICE_ACCOUNT": "{}",
		"FAL_KEY":                  "fal_key",
		"RESEND_API_KEY":           "resend_key",
		"BACKEND_URL":              "http://localhost:5002",
		"GOOGLE_CLIENT_ID":         "client_id",
		"GOOGLE_PACKAGE_NAME":      "package_name",
		"GOOGLE_PUBSUB_AUDIENCE":   "audience",
		"MODAL_CAPTION_URL":        "http://modal",
		"MODAL_KEY":                "modal_key",
		"MODAL_SECRET":             "modal_secret",
	}
	for k, v := range envVars {
		if os.Getenv(k) == "" {
			os.Setenv(k, v)
		}
	}
	config.Load()
}

func TestAuthMiddleware(t *testing.T) {
	gin.SetMode(gin.TestMode)
	initConfig()

	r := gin.New()
	r.Use(AuthMiddleware)
	r.GET("/test", func(ctx *gin.Context) {
		uid, _ := ctx.Get("uid")
		role, _ := ctx.Get("role")
		verified, _ := ctx.Get("verified")
		ctx.JSON(http.StatusOK, gin.H{
			"uid":      uid,
			"role":     role,
			"verified": verified,
		})
	})

	t.Run("missing token", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/test", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("bad header", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/test", nil)
		req.Header.Set("Authorization", "Bearer ")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("invalid jwt", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/test", nil)
		req.Header.Set("Authorization", "Bearer invalidtoken")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("valid jwt", func(t *testing.T) {
		u := &models.User{
			Role:     "user",
			Verified: true,
		}
		u.ID = 10
		tok, _, err := libs.GetJwt(u)
		if err != nil {
			t.Fatalf("failed to generate token: %v", err)
		}

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/test", nil)
		req.Header.Set("Authorization", "Bearer "+tok)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Errorf("expected status 200, got %d", w.Code)
		}
	})
}

func TestRequireVerify(t *testing.T) {
	gin.SetMode(gin.TestMode)

	r := gin.New()
	r.Use(RequireVerify)
	r.GET("/test", func(ctx *gin.Context) {
		ctx.Status(http.StatusOK)
	})

	t.Run("unverified", func(t *testing.T) {
		rUnverified := gin.New()
		rUnverified.Use(func(ctx *gin.Context) {
			ctx.Set("verified", false)
		}, RequireVerify)
		rUnverified.GET("/test", func(ctx *gin.Context) {
			ctx.Status(http.StatusOK)
		})

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/test", nil)
		rUnverified.ServeHTTP(w, req)

		if w.Code != http.StatusForbidden {
			t.Errorf("expected status 403, got %d", w.Code)
		}
	})

	t.Run("missing verified", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/test", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusForbidden {
			t.Errorf("expected status 403, got %d", w.Code)
		}
	})

	t.Run("verified", func(t *testing.T) {
		rVerified := gin.New()
		rVerified.Use(func(ctx *gin.Context) {
			ctx.Set("verified", true)
		}, RequireVerify)
		rVerified.GET("/test", func(ctx *gin.Context) {
			ctx.Status(http.StatusOK)
		})

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/test", nil)
		rVerified.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Errorf("expected status 200, got %d", w.Code)
		}
	})
}
