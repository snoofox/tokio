package tests

import (
	"api/config"
	"api/middleware"
	"api/models"
	"api/routes"
	"api/util"
	"fmt"
	"os"
	"strconv"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/joho/godotenv"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/datatypes"
	"gorm.io/driver/postgres"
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

	godotenv.Load("../../.env")

	var missing []string
	if os.Getenv("TEST_DATABASE_URL") == "" {
		missing = append(missing, "TEST_DATABASE_URL")
	}
	if os.Getenv("DATABASE_URL") == "" {
		missing = append(missing, "DATABASE_URL")
	}
	if len(missing) > 0 {
		fmt.Printf("Missing required environment variables: %v\n", missing)
	}

	cfg, err := config.Load()
	if err != nil {
		fmt.Printf("Config validation warning (some tests may fail): %v\n", err)
	}
	_ = cfg

	dsn := os.Getenv("TEST_DATABASE_URL")

	testDB, err = gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		panic("failed to connect test database")
	}
	testDB.AutoMigrate(&models.User{}, &routes.MastraThread{}, &routes.MastraMessage{}, &models.Feature{}, &models.PlanFeatureLimit{}, &models.UserFeatureUsage{}, &models.Product{}, &models.Comment{}, &models.WardrobeItem{}, &models.Bookmark{}, &models.Event{})

	router = setupRouter()
	protectedRouter = setupProtectedRouter()
	code := m.Run()
	os.Exit(code)
}

func clearUsers() {
	testDB.Exec("TRUNCATE TABLE user_feature_usages, plan_feature_limits, features, mastra_messages, mastra_threads, bookmarks, events, wardrobe_items, users RESTART IDENTITY CASCADE")
}

func createTestUser(email, password string) *models.User {
	hash, _ := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	user := &models.User{
		Name:     "Test User",
		Email:    email,
		Password: string(hash),
		Age:      25,
		Gender:   "male",
		Pics:     datatypes.JSON(`["pic1.jpg"]`),
		Pref:     datatypes.JSON(`{}`),
	}
	testDB.Create(user)
	return user
}

type Claims = util.Claims

func getTestJwt(userID uint) (access, refresh string, err error) {
	return util.GetJwt(strconv.FormatUint(uint64(userID), 10))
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
