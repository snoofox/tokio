package tests

import (
	"api/models"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/stretchr/testify/assert"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

var testDB *gorm.DB
var router *gin.Engine

func TestMain(m *testing.M) {
	gin.SetMode(gin.TestMode)
	os.Setenv("JWT_SECRET", "test-secret-key-for-testing")

	var err error
	testDB, err = gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		panic("failed to connect test database")
	}
	testDB.AutoMigrate(&models.User{})

	router = setupRouter()
	code := m.Run()
	os.Exit(code)
}

func setupRouter() *gin.Engine {
	r := gin.New()
	r.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Next()
	})

	auth := r.Group("/auth")
	{
		auth.POST("/login", loginHandler)
		auth.POST("/register", registerHandler)
		auth.POST("/refresh", refreshHandler)
	}
	return r
}

func clearUsers() {
	testDB.Exec("DELETE FROM users")
}

func createTestUser(email, password string) *models.User {
	hash, _ := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	user := &models.User{
		Name:     "Test User",
		Email:    email,
		Password: string(hash),
		Age:      25,
		Gender:   "male",
		Pics:     models.JSONB(`["pic1.jpg"]`),
		Pref:     models.JSONB(`{}`),
	}
	testDB.Create(user)
	return user
}

func TestLogin_Success(t *testing.T) {
	clearUsers()
	createTestUser("test@example.com", "password123")

	body := map[string]string{
		"email":    "test@example.com",
		"password": "password123",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]string
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.NotEmpty(t, resp["access"])
	assert.NotEmpty(t, resp["refresh"])
}

func TestLogin_InvalidEmail(t *testing.T) {
	clearUsers()

	body := map[string]string{
		"email":    "nonexistent@example.com",
		"password": "password123",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)

	var resp map[string]string
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.Equal(t, "invalid credentials", resp["error"])
}

func TestLogin_WrongPassword(t *testing.T) {
	clearUsers()
	createTestUser("test@example.com", "password123")

	body := map[string]string{
		"email":    "test@example.com",
		"password": "wrongpassword",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestLogin_InvalidInput(t *testing.T) {
	body := map[string]string{
		"email": "not-an-email",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRegister_Success(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     "New User",
		"email":    "newuser@example.com",
		"password": "securepass123",
		"age":      25,
		"gender":   "female",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusCreated, w.Code)

	var resp map[string]string
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.NotEmpty(t, resp["access"])
	assert.NotEmpty(t, resp["refresh"])
}

func TestRegister_DuplicateEmail(t *testing.T) {
	clearUsers()
	createTestUser("existing@example.com", "password123")

	body := map[string]any{
		"name":     "Another User",
		"email":    "existing@example.com",
		"password": "securepass123",
		"age":      25,
		"gender":   "male",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusConflict, w.Code)

	var resp map[string]string
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.Equal(t, "email already registered", resp["error"])
}

func TestRegister_ValidationErrors(t *testing.T) {
	tests := []struct {
		name string
		body map[string]any
	}{
		{
			name: "missing name",
			body: map[string]any{
				"email":    "test@example.com",
				"password": "securepass123",
				"age":      25,
				"gender":   "male",
				"pics":     []string{"pic1.jpg"},
			},
		},
		{
			name: "short password",
			body: map[string]any{
				"name":     "Test",
				"email":    "test@example.com",
				"password": "short",
				"age":      25,
				"gender":   "male",
				"pics":     []string{"pic1.jpg"},
			},
		},
		{
			name: "invalid gender",
			body: map[string]any{
				"name":     "Test",
				"email":    "test@example.com",
				"password": "securepass123",
				"age":      25,
				"gender":   "invalid",
				"pics":     []string{"pic1.jpg"},
			},
		},
		{
			name: "age too young",
			body: map[string]any{
				"name":     "Test",
				"email":    "test@example.com",
				"password": "securepass123",
				"age":      10,
				"gender":   "male",
				"pics":     []string{"pic1.jpg"},
			},
		},
		{
			name: "empty pics",
			body: map[string]any{
				"name":     "Test",
				"email":    "test@example.com",
				"password": "securepass123",
				"age":      25,
				"gender":   "male",
				"pics":     []string{},
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			jsonBody, _ := json.Marshal(tt.body)
			req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()

			router.ServeHTTP(w, req)

			assert.Equal(t, http.StatusBadRequest, w.Code)
		})
	}
}

func TestRefresh_Success(t *testing.T) {
	clearUsers()
	user := createTestUser("test@example.com", "password123")

	_, refresh, _ := getTestJwt(user.ID)

	body := map[string]string{
		"refresh": refresh,
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/refresh", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]string
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.NotEmpty(t, resp["access"])
}

func TestRefresh_InvalidToken(t *testing.T) {
	body := map[string]string{
		"refresh": "invalid-token",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/refresh", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestRefresh_MissingToken(t *testing.T) {
	body := map[string]string{}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/refresh", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestLogin_EmptyBody(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer([]byte("{}")))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestLogin_MalformedJSON(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer([]byte("not json")))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestLogin_SQLInjectionAttempt(t *testing.T) {
	clearUsers()
	createTestUser("test@example.com", "password123")

	body := map[string]string{
		"email":    "test@example.com' OR '1'='1",
		"password": "password123",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestLogin_ExtremelyLongEmail(t *testing.T) {
	longEmail := strings.Repeat("a", 1000) + "@example.com"
	body := map[string]string{
		"email":    longEmail,
		"password": "password123",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.NotEqual(t, http.StatusOK, w.Code)
}

func TestLogin_NullBytes(t *testing.T) {
	body := map[string]string{
		"email":    "test\x00@example.com",
		"password": "password123",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.NotEqual(t, http.StatusOK, w.Code)
}

func TestRegister_ExtremelyLongName(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     strings.Repeat("a", 1000),
		"email":    "test@example.com",
		"password": "securepass123",
		"age":      25,
		"gender":   "male",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRegister_TooManyPics(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     "Test",
		"email":    "test@example.com",
		"password": "securepass123",
		"age":      25,
		"gender":   "male",
		"pics":     []string{"1.jpg", "2.jpg", "3.jpg", "4.jpg", "5.jpg", "6.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRegister_NegativeAge(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     "Test",
		"email":    "test@example.com",
		"password": "securepass123",
		"age":      -5,
		"gender":   "male",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRegister_AgeOver120(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     "Test",
		"email":    "test@example.com",
		"password": "securepass123",
		"age":      150,
		"gender":   "male",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRegister_EmptyEmail(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     "Test",
		"email":    "",
		"password": "securepass123",
		"age":      25,
		"gender":   "male",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRegister_InvalidEmailFormat(t *testing.T) {
	tests := []string{
		"notanemail",
		"@example.com",
		"test@",
		"test@@example.com",
		"test@example",
		"test example@example.com",
	}

	for _, email := range tests {
		t.Run(email, func(t *testing.T) {
			clearUsers()

			body := map[string]any{
				"name":     "Test",
				"email":    email,
				"password": "securepass123",
				"age":      25,
				"gender":   "male",
				"pics":     []string{"pic1.jpg"},
			}
			jsonBody, _ := json.Marshal(body)

			req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()

			router.ServeHTTP(w, req)

			assert.Equal(t, http.StatusBadRequest, w.Code)
		})
	}
}

func TestRegister_SpecialCharactersInName(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     "Test<script>alert('xss')</script>",
		"email":    "test@example.com",
		"password": "securepass123",
		"age":      25,
		"gender":   "male",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.NotEqual(t, http.StatusInternalServerError, w.Code)
}

func TestRegister_UnicodeInName(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     "测试用户",
		"email":    "test@example.com",
		"password": "securepass123",
		"age":      25,
		"gender":   "male",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.NotEqual(t, http.StatusInternalServerError, w.Code)
}

func TestRegister_MalformedPicsArray(t *testing.T) {
	clearUsers()

	jsonBody := []byte(`{
		"name": "Test",
		"email": "test@example.com",
		"password": "securepass123",
		"age": 25,
		"gender": "male",
		"pics": "not-an-array"
	}`)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRegister_NullPics(t *testing.T) {
	clearUsers()

	jsonBody := []byte(`{
		"name": "Test",
		"email": "test@example.com",
		"password": "securepass123",
		"age": 25,
		"gender": "male",
		"pics": null
	}`)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRegister_CaseSensitiveGender(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     "Test",
		"email":    "test@example.com",
		"password": "securepass123",
		"age":      25,
		"gender":   "Male",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRefresh_ExpiredToken(t *testing.T) {
	clearUsers()
	user := createTestUser("test@example.com", "password123")

	now := time.Now()
	uid := strconv.FormatUint(uint64(user.ID), 10)
	expiredToken := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(-1 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(now.Add(-2 * time.Hour)),
			Issuer:    "tokio",
		},
	})
	tokenString, _ := expiredToken.SignedString(jwtSecret)

	body := map[string]string{
		"refresh": tokenString,
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/refresh", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestRefresh_WrongIssuer(t *testing.T) {
	clearUsers()
	user := createTestUser("test@example.com", "password123")

	now := time.Now()
	uid := strconv.FormatUint(uint64(user.ID), 10)
	wrongIssuerToken := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(1 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    "wrong-issuer",
		},
	})
	tokenString, _ := wrongIssuerToken.SignedString(jwtSecret)

	body := map[string]string{
		"refresh": tokenString,
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/refresh", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.NotEqual(t, http.StatusInternalServerError, w.Code)
}

func TestRefresh_EmptyToken(t *testing.T) {
	body := map[string]string{
		"refresh": "",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/refresh", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestRefresh_TokenWithWrongSignature(t *testing.T) {
	clearUsers()
	user := createTestUser("test@example.com", "password123")

	now := time.Now()
	uid := strconv.FormatUint(uint64(user.ID), 10)
	wrongSecretToken := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(1 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    "tokio",
		},
	})
	tokenString, _ := wrongSecretToken.SignedString([]byte("wrong-secret"))

	body := map[string]string{
		"refresh": tokenString,
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/refresh", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestLogin_CaseInsensitiveEmail(t *testing.T) {
	clearUsers()
	createTestUser("test@example.com", "password123")

	body := map[string]string{
		"email":    "TEST@EXAMPLE.COM",
		"password": "password123",
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/login", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.NotEqual(t, http.StatusOK, w.Code)
}

func TestRegister_WhitespaceInEmail(t *testing.T) {
	clearUsers()

	body := map[string]any{
		"name":     "Test",
		"email":    " test@example.com ",
		"password": "securepass123",
		"age":      25,
		"gender":   "male",
		"pics":     []string{"pic1.jpg"},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.NotEqual(t, http.StatusInternalServerError, w.Code)
}
