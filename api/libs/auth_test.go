package libs

import (
	"api/config"
	"api/models"
	"os"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v4"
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

func TestGetAndParseJwt(t *testing.T) {
	initConfig()

	u := &models.User{
		Role:     "user",
		Verified: true,
	}
	u.ID = 5

	acc, ref, err := GetJwt(u)
	if err != nil {
		t.Fatalf("unexpected error generating jwt: %v", err)
	}
	if acc == "" || ref == "" {
		t.Fatal("expected non-empty tokens")
	}

	claims, err := ParseJwt(acc)
	if err != nil {
		t.Fatalf("unexpected error parsing jwt: %v", err)
	}
	if claims.UserID != "5" {
		t.Errorf("expected user id '5', got %q", claims.UserID)
	}
	if claims.Role != "user" {
		t.Errorf("expected role 'user', got %q", claims.Role)
	}
	if !claims.Verified {
		t.Error("expected verified true")
	}
}

func TestParseJwtInvalid(t *testing.T) {
	initConfig()

	tests := []struct {
		name string
		tok  string
	}{
		{"empty token", ""},
		{"invalid format", "invalid.token.string"},
		{"malformed jwt", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.invalid"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := ParseJwt(tt.tok)
			if err == nil {
				t.Errorf("expected error for %s, got nil", tt.name)
			}
		})
	}

	t.Run("wrong secret", func(t *testing.T) {
		claims := Claims{
			UserID: "1",
			RegisteredClaims: jwt.RegisteredClaims{
				ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
			},
		}
		tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
		signed, _ := tok.SignedString([]byte("wrongsecret"))

		_, err := ParseJwt(signed)
		if err == nil {
			t.Error("expected error for token with wrong secret")
		}
	})

	t.Run("expired token", func(t *testing.T) {
		claims := Claims{
			UserID: "1",
			RegisteredClaims: jwt.RegisteredClaims{
				ExpiresAt: jwt.NewNumericDate(time.Now().Add(-time.Hour)),
			},
		}
		tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
		signed, _ := tok.SignedString([]byte(config.Get().JWTSecret))

		_, err := ParseJwt(signed)
		if err == nil {
			t.Error("expected error for expired token")
		}
	})
}
