package tests

import (
	"api/middleware"
	"api/models"
	"api/routes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"gorm.io/datatypes"
)

func createTestProduct(title, category string, price float64) *models.Product {
	safeTitle := strings.ReplaceAll(strings.ToLower(title), " ", "-")
	id := "test:" + safeTitle + ":" + strconv.FormatInt(time.Now().UnixNano(), 10)
	p := &models.Product{
		ID:        id,
		URL:       "https://example.com/" + title,
		Title:     title,
		Brand:     "TestBrand",
		Price:     price,
		Currency:  "USD",
		Category:  category,
		Fabric:    "Cotton",
		Images:    datatypes.JSON(`["image1.jpg"]`),
		Available: true,
		FetchAt:   time.Now(),
	}
	testDB.Create(p)
	return p
}

func TestProductDetails_Success(t *testing.T) {
	clearUsers()

	user := createTestUser("test@example.com", "password123")
	access, _, _ := getTestJwt(user.ID)

	p := createTestProduct("Test Product", "Shirts", 29.99)
	pid := p.ID

	req := httptest.NewRequest(http.MethodGet, "/product/"+pid, nil)
	req.Header.Set("Authorization", "Bearer "+access)
	w := httptest.NewRecorder()

	protectedRouter.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.NotNil(t, resp["product"])
	assert.Equal(t, "", resp["user_action"])
	assert.Equal(t, false, resp["is_bookmarked"])
}

func TestProductDetails_NotFound(t *testing.T) {

	clearUsers()

	user := createTestUser("test@example.com", "password123")
	access, _, _ := getTestJwt(user.ID)

	req := httptest.NewRequest(http.MethodGet, "/product/99999", nil)
	req.Header.Set("Authorization", "Bearer "+access)
	w := httptest.NewRecorder()

	protectedRouter.ServeHTTP(w, req)

	assert.Equal(t, http.StatusNotFound, w.Code)
}

func TestProductDetails_InvalidID(t *testing.T) {

	clearUsers()

	user := createTestUser("test@example.com", "password123")
	access, _, _ := getTestJwt(user.ID)

	req := httptest.NewRequest(http.MethodGet, "/product/invalid", nil)
	req.Header.Set("Authorization", "Bearer "+access)
	w := httptest.NewRecorder()

	protectedRouter.ServeHTTP(w, req)

	// Since ID is now a string, any non-existing ID is just Not Found
	assert.Equal(t, http.StatusNotFound, w.Code)
}

func TestProductDetails_WithBookmark(t *testing.T) {

	clearUsers()

	user := createTestUser("test@example.com", "password123")
	access, _, _ := getTestJwt(user.ID)

	p := createTestProduct("Test Product", "Shirts", 29.99)
	pid := p.ID

	testDB.Create(&models.Bookmark{
		UserID:    user.ID,
		ProductID: p.ID,
	})

	req := httptest.NewRequest(http.MethodGet, "/product/"+pid, nil)
	req.Header.Set("Authorization", "Bearer "+access)
	w := httptest.NewRecorder()

	protectedRouter.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.Equal(t, true, resp["is_bookmarked"])
}

func TestProductDetails_WithUserAction(t *testing.T) {

	clearUsers()

	user := createTestUser("test@example.com", "password123")
	access, _, _ := getTestJwt(user.ID)

	p := createTestProduct("Test Product", "Shirts", 29.99)
	pid := p.ID

	testDB.Create(&models.Event{
		UserID:    user.ID,
		ProductID: p.ID,
		Action:    "like",
	})

	req := httptest.NewRequest(http.MethodGet, "/product/"+pid, nil)
	req.Header.Set("Authorization", "Bearer "+access)
	w := httptest.NewRecorder()

	protectedRouter.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.Equal(t, "like", resp["user_action"])
}

func TestProductDetails_Unauthorized(t *testing.T) {

	p := createTestProduct("Test Product", "Shirts", 29.99)
	pid := p.ID

	req := httptest.NewRequest(http.MethodGet, "/product/"+pid, nil)
	w := httptest.NewRecorder()

	protectedRouter.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestProductDetails_InvalidToken(t *testing.T) {

	p := createTestProduct("Test Product", "Shirts", 29.99)
	pid := p.ID

	req := httptest.NewRequest(http.MethodGet, "/product/"+pid, nil)
	req.Header.Set("Authorization", "Bearer invalid-token")
	w := httptest.NewRecorder()

	protectedRouter.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestFeed_NoVectorDB(t *testing.T) {

	clearUsers()

	user := createTestUser("test@example.com", "password123")
	access, _, _ := getTestJwt(user.ID)

	r := gin.New()
	r.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Next()
	})
	r.Use(middleware.AuthMiddleware)
	r.GET("/feed", routes.Feed)

	req := httptest.NewRequest(http.MethodGet, "/feed", nil)
	req.Header.Set("Authorization", "Bearer "+access)
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	assert.Equal(t, http.StatusInternalServerError, w.Code)

	var resp map[string]string
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.Equal(t, "vector db not found", resp["message"])
}

func TestFeed_InvalidPage(t *testing.T) {

	clearUsers()

	user := createTestUser("test@example.com", "password123")
	access, _, _ := getTestJwt(user.ID)

	tests := []string{"0", "-1", "abc", "1.5"}

	for _, page := range tests {
		t.Run("page="+page, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/feed?page="+page, nil)
			req.Header.Set("Authorization", "Bearer "+access)
			w := httptest.NewRecorder()

			protectedRouter.ServeHTTP(w, req)

			assert.Equal(t, http.StatusBadRequest, w.Code)
		})
	}
}

func TestFeed_Unauthorized(t *testing.T) {

	req := httptest.NewRequest(http.MethodGet, "/feed", nil)
	w := httptest.NewRecorder()

	protectedRouter.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestFeed_ExpiredToken(t *testing.T) {

	clearUsers()

	user := createTestUser("test@example.com", "password123")
	expiredToken := createExpiredToken(user.ID)

	req := httptest.NewRequest(http.MethodGet, "/feed", nil)
	req.Header.Set("Authorization", "Bearer "+expiredToken)
	w := httptest.NewRecorder()

	protectedRouter.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}
