package routes

import (
	"api/testutil"
	"api/models"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

func TestRegister(t *testing.T) {
	db := testutil.SetupTestDB(t)

	r := gin.New()
	r.POST("/register", func(ctx *gin.Context) {
		ctx.Set("db", db)
		Register(ctx)
	})

	t.Run("success", func(t *testing.T) {
		body := map[string]any{
			"name":     "Test User",
			"email":    "testreg@example.com",
			"password": "password123",
			"age":      25,
			"gender":   "male",
			"currency": "USD",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/register", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusCreated {
			t.Fatalf("expected status 201, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]string
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if res["access"] == "" || res["refresh"] == "" {
			t.Errorf("expected access and refresh tokens in response")
		}
	})

	t.Run("invalid input", func(t *testing.T) {
		body := map[string]any{
			"email": "invalid-email",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/register", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("invalid gender", func(t *testing.T) {
		body := map[string]any{
			"name":     "Test User",
			"email":    "gender@example.com",
			"password": "password123",
			"age":      25,
			"gender":   "invalid_gender",
			"currency": "USD",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/register", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("duplicate email", func(t *testing.T) {
		body := map[string]any{
			"name":     "Test User",
			"email":    "duplicate@example.com",
			"password": "password123",
			"age":      25,
			"gender":   "female",
			"currency": "USD",
		}
		b, _ := json.Marshal(body)

		w1 := httptest.NewRecorder()
		req1, _ := http.NewRequest("POST", "/register", bytes.NewBuffer(b))
		req1.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w1, req1)

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", "/register", bytes.NewBuffer(b))
		req2.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusConflict {
			t.Errorf("expected status 409, got %d", w2.Code)
		}
		var res map[string]string
		if err := json.Unmarshal(w2.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse duplicate-email response: %v", err)
		}
		if res["error"] != "email already registered" {
			t.Errorf("expected error 'email already registered', got %q", res["error"])
		}
	})

	t.Run("malformed json body", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/register", bytes.NewBufferString(`{email: invalid json}`))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("wrong field types", func(t *testing.T) {
		body := map[string]any{
			"name":     12345,
			"email":    true,
			"password": []string{"secret"},
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/register", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}

func TestLogin(t *testing.T) {
	db := testutil.SetupTestDB(t)
	testutil.CleanDB(db)

	hash, _ := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.DefaultCost)
	u := models.User{
		Name:     "Login User",
		Email:    "login_auth_test@example.com",
		Password: string(hash),
	}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	r := gin.New()
	r.POST("/login", func(ctx *gin.Context) {
		ctx.Set("db", db)
		Login(ctx)
	})

	t.Run("success", func(t *testing.T) {
		body := map[string]string{
			"email":    "login_auth_test@example.com",
			"password": "password123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/login", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]string
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if res["access"] == "" || res["refresh"] == "" {
			t.Errorf("expected access and refresh tokens")
		}
	})

	t.Run("invalid credentials", func(t *testing.T) {
		body := map[string]string{
			"email":    "login@example.com",
			"password": "wrongpassword",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/login", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("user not found", func(t *testing.T) {
		body := map[string]string{
			"email":    "nobody@example.com",
			"password": "password123",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/login", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("invalid input", func(t *testing.T) {
		body := map[string]string{
			"email": "not-an-email",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/login", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}

func TestRefresh(t *testing.T) {
	db := testutil.SetupTestDB(t)
	testutil.CleanDB(db)

	hash, _ := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.DefaultCost)
	u := models.User{
		Name:     "Refresh User",
		Email:    "refresh_auth_test@example.com",
		Password: string(hash),
	}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	r := gin.New()
	r.POST("/login", func(ctx *gin.Context) {
		ctx.Set("db", db)
		Login(ctx)
	})
	r.POST("/refresh", func(ctx *gin.Context) {
		ctx.Set("db", db)
		Refresh(ctx)
	})

	body := map[string]string{
		"email":    "refresh_auth_test@example.com",
		"password": "password123",
	}
	b, _ := json.Marshal(body)
	w := httptest.NewRecorder()
	req, _ := http.NewRequest("POST", "/login", bytes.NewBuffer(b))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)

	var loginRes map[string]string
	_ = json.Unmarshal(w.Body.Bytes(), &loginRes)
	refTok := loginRes["refresh"]

	t.Run("success", func(t *testing.T) {
		refBody := map[string]string{"refresh": refTok}
		rb, _ := json.Marshal(refBody)

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", "/refresh", bytes.NewBuffer(rb))
		req2.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w2.Code, w2.Body.String())
		}

		var refRes map[string]string
		if err := json.Unmarshal(w2.Body.Bytes(), &refRes); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if refRes["access"] == "" || refRes["refresh"] == "" {
			t.Errorf("expected new access and refresh tokens")
		}
	})

	t.Run("invalid token format", func(t *testing.T) {
		refBody := map[string]string{"refresh": "invalidformatnodot"}
		rb, _ := json.Marshal(refBody)

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", "/refresh", bytes.NewBuffer(rb))
		req2.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w2.Code)
		}
	})

	t.Run("invalid token", func(t *testing.T) {
		refBody := map[string]string{"refresh": "1.nonexistentsessiontoken"}
		rb, _ := json.Marshal(refBody)

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", "/refresh", bytes.NewBuffer(rb))
		req2.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w2.Code)
		}
	})

	t.Run("invalid input", func(t *testing.T) {
		rb, _ := json.Marshal(map[string]string{})

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", "/refresh", bytes.NewBuffer(rb))
		req2.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w2.Code)
		}
	})
}

func TestLogout(t *testing.T) {
	db := testutil.SetupTestDB(t)
	testutil.CleanDB(db)

	hash, _ := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.DefaultCost)
	u := models.User{
		Name:     "Logout User",
		Email:    "logout_auth_test@example.com",
		Password: string(hash),
	}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	r := gin.New()
	r.POST("/login", func(ctx *gin.Context) {
		ctx.Set("db", db)
		Login(ctx)
	})
	r.POST("/logout", func(ctx *gin.Context) {
		ctx.Set("db", db)
		Logout(ctx)
	})

	body := map[string]string{
		"email":    "logout_auth_test@example.com",
		"password": "password123",
	}
	b, _ := json.Marshal(body)
	w := httptest.NewRecorder()
	req, _ := http.NewRequest("POST", "/login", bytes.NewBuffer(b))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)

	var loginRes map[string]string
	_ = json.Unmarshal(w.Body.Bytes(), &loginRes)
	refTok := loginRes["refresh"]

	t.Run("success", func(t *testing.T) {
		refBody := map[string]string{"refresh": refTok}
		rb, _ := json.Marshal(refBody)

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", "/logout", bytes.NewBuffer(rb))
		req2.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w2.Code, w2.Body.String())
		}

		var count int64
		db.Model(&models.Session{}).Where("user_id = ?", u.ID).Count(&count)
		if count != 0 {
			t.Errorf("expected session to be deleted, found %d", count)
		}
	})

	t.Run("invalid input", func(t *testing.T) {
		rb, _ := json.Marshal(map[string]string{})

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", "/logout", bytes.NewBuffer(rb))
		req2.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w2.Code)
		}
	})
}
