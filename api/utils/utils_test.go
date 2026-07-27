package utils

import (
	"api/config"
	"encoding/json"
	"net/http/httptest"
	"os"
	"strings"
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
		"IMAGE_PROXIES":            "https://proxy1.com/,https://proxy2.com/",
	}
	for k, v := range envVars {
		if os.Getenv(k) == "" {
			os.Setenv(k, v)
		}
	}
	config.Load()
}

func TestGetUID(t *testing.T) {
	gin.SetMode(gin.TestMode)

	t.Run("missing", func(t *testing.T) {
		ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
		uid, ok := GetUID(ctx)
		if ok || uid != 0 {
			t.Errorf("expected 0, false; got %d, %t", uid, ok)
		}
	})

	t.Run("valid string", func(t *testing.T) {
		ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
		ctx.Set("uid", "42")
		uid, ok := GetUID(ctx)
		if !ok || uid != 42 {
			t.Errorf("expected 42, true; got %d, %t", uid, ok)
		}
	})

	t.Run("invalid string", func(t *testing.T) {
		ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
		ctx.Set("uid", "abc")
		uid, ok := GetUID(ctx)
		if ok || uid != 0 {
			t.Errorf("expected 0, false; got %d, %t", uid, ok)
		}
	})

	t.Run("non string type", func(t *testing.T) {
		ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
		ctx.Set("uid", 123)
		uid, ok := GetUID(ctx)
		if ok || uid != 0 {
			t.Errorf("expected 0, false; got %d, %t", uid, ok)
		}
	})
}

func TestNormalizeGender(t *testing.T) {
	tests := []struct {
		input string
		want  string
	}{
		{"male", "male"},
		{"MEN", "male"},
		{"m", "male"},
		{"female", "female"},
		{"Women", "female"},
		{"f", "female"},
		{"unisex", "unisex"},
		{"U", "unisex"},
		{"kids", "kids"},
		{"KID", "kids"},
		{"k", "kids"},
		{"unknown", "unknown"},
		{"all", "All"},
		{"other", ""},
		{"", ""},
	}

	for _, tt := range tests {
		got := NormalizeGender(tt.input)
		if got != tt.want {
			t.Errorf("NormalizeGender(%q) = %q; want %q", tt.input, got, tt.want)
		}
	}
}

func TestProxyImageURL(t *testing.T) {
	initConfig()

	if got := ProxyImageURL(""); got != "" {
		t.Errorf("expected empty string, got %q", got)
	}

	raw := "https://proxy1.com/img.jpg"
	if got := ProxyImageURL(raw); got != raw {
		t.Errorf("expected %q, got %q", raw, got)
	}

	img := "http://example.com/pic.jpg"
	got := ProxyImageURL(img)
	if !strings.HasPrefix(got, "https://proxy1.com/") && !strings.HasPrefix(got, "https://proxy2.com/") {
		t.Errorf("expected proxied url, got %q", got)
	}
}

func TestProxyImagesJSON(t *testing.T) {
	initConfig()

	if got := ProxyImagesJSON(nil); got != nil {
		t.Errorf("expected nil, got %v", got)
	}

	inv := []byte("invalid json")
	if got := ProxyImagesJSON(inv); string(got) != string(inv) {
		t.Errorf("expected %s, got %s", inv, got)
	}

	in := []byte(`["https://example.com/1.jpg"]`)
	out := ProxyImagesJSON(in)
	var arr []string
	if err := json.Unmarshal(out, &arr); err != nil {
		t.Fatalf("unmarshal error: %v", err)
	}
	if len(arr) != 1 || !strings.Contains(arr[0], "example.com/1.jpg") {
		t.Errorf("unexpected output: %s", out)
	}
}

func TestGetExt(t *testing.T) {
	tests := []struct {
		mime    string
		wantExt string
		wantOk  bool
	}{
		{"image/jpeg", ".jpg", true},
		{"IMAGE/JPG", ".jpg", true},
		{"image/png", ".png", true},
		{"image/webp", ".webp", true},
		{"image/gif", "", false},
		{"text/html", "", false},
	}

	for _, tt := range tests {
		ext, ok := GetExt(tt.mime)
		if ext != tt.wantExt || ok != tt.wantOk {
			t.Errorf("GetExt(%q) = (%q, %t); want (%q, %t)", tt.mime, ext, ok, tt.wantExt, tt.wantOk)
		}
	}
}
