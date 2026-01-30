package tests

import (
	"api/middleware"
	"api/models"
	"api/routes"
	"api/util"
	"os"
	"strconv"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

var (
	jwtSecret       = []byte("test-secret-key-for-testing")
	testDB          *gorm.DB
	router          *gin.Engine
	protectedRouter *gin.Engine
)

func TestMain(m *testing.M) {
	gin.SetMode(gin.TestMode)
	os.Setenv("JWT_SECRET", "test-secret-key-for-testing")

	var err error
	testDB, err = gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		panic("failed to connect test database")
	}
	testDB.AutoMigrate(&models.User{}, &models.Conversation{}, &models.Message{}, &models.RateLimit{}, &models.Product{}, &models.Comment{})
    // Added other models needed for tests

	router = setupRouter()
	protectedRouter = setupProtectedRouter()
	code := m.Run()
	os.Exit(code)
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

type Claims = util.Claims

func getTestJwt(userID uint) (access, refresh string, err error) {
	return util.GetJwt(strconv.FormatUint(uint64(userID), 10))
}

func parseTestJwt(tok string) (*util.Claims, error) {
	return util.ParseJwt(tok)
}

func getAccessToken(uid string) (string, error) {
	return util.GetAccessToken(uid)
}

func getDB(c *gin.Context) *gorm.DB {
	return util.GetDB(c)
}

func setupRouter() *gin.Engine {
	r := gin.New()
	r.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Next()
	})

	auth := r.Group("/auth")
	{
		auth.POST("/login", routes.Login)
		auth.POST("/register", routes.Register)
		auth.POST("/refresh", routes.Refresh)
	}
	return r
}

func setupProtectedRouter() *gin.Engine {
	r := gin.New()
	r.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		// Mock vector to avoid 500 in Feed handler
		c.Set("vector", "mock-vector-client")
		c.Next()
	})

	r.Use(middleware.AuthMiddleware)

	r.GET("/product/:id", routes.ProductDetails)
	r.GET("/feed", routes.Feed)

	return r
}

func createExpiredToken(userID uint) string {
	now := time.Now()
	uid := strconv.FormatUint(uint64(userID), 10)
	expiredToken := jwt.NewWithClaims(jwt.SigningMethodHS256, util.Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(-1 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(now.Add(-2 * time.Hour)),
			Issuer:    "tokio",
		},
	})
	tokenString, _ := expiredToken.SignedString(jwtSecret)
	return tokenString
}