package tests

import (
	"api/models"
	"api/testutil"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestUserLifecycleIntegration(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	buf, _ := json.Marshal(map[string]any{
		"name":     "Integration User",
		"email":    "integration@tokio.app",
		"password": "password123",
		"age":      25,
		"gender":   "male",
		"currency": "USD",
	})
	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(buf))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusCreated {
		t.Fatalf("register failed: %d", w.Code)
	}

	var res struct {
		Access  string `json:"access"`
		Refresh string `json:"refresh"`
	}
	json.Unmarshal(w.Body.Bytes(), &res)
	if res.Access == "" || res.Refresh == "" {
		t.Fatal("missing tokens")
	}

	var u models.User
	if err := db.Where("email = ?", "integration@tokio.app").First(&u).Error; err != nil {
		t.Fatalf("user not found in db: %v", err)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/auth/me", nil)
	req.Header.Set("Authorization", "Bearer "+res.Access)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get me failed: %d", w.Code)
	}

	buf, _ = json.Marshal(map[string]any{"name": "Updated User", "age": 26})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPut, "/auth/me", bytes.NewBuffer(buf))
	req.Header.Set("Authorization", "Bearer "+res.Access)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("update me failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/auth/verify-email", nil)
	req.Header.Set("Authorization", "Bearer "+res.Access)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("send verify email failed: %d", w.Code)
	}

	var tok models.VerificationToken
	if err := db.Where("user_id = ?", u.ID).First(&tok).Error; err != nil {
		t.Fatalf("verification token not found: %v", err)
	}

	buf, _ = json.Marshal(map[string]string{"token": tok.Token})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/auth/verify-email/confirm", bytes.NewBuffer(buf))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("confirm verify email failed: %d", w.Code)
	}

	buf, _ = json.Marshal(map[string]string{
		"email":    "integration@tokio.app",
		"password": "password123",
	})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer(buf))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("login failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, "/auth/me", nil)
	req.Header.Set("Authorization", "Bearer "+res.Access)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("delete me failed: %d", w.Code)
	}
}
