package testutil

import (
	"api/config"
	"api/models"
	"bytes"
	"io"
	"net/http"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/pgvector/pgvector-go"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type mockTransport struct{}

func (m *mockTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	return &http.Response{
		StatusCode: http.StatusOK,
		Body:       io.NopCloser(bytes.NewBufferString(`{"id":"mock_id"}`)),
		Header:     make(http.Header),
	}, nil
}

var (
	once        sync.Once
	migrateOnce sync.Once
)

func InitTestEnv() {
	once.Do(func() {
		gin.SetMode(gin.TestMode)
		http.DefaultTransport = &mockTransport{}

		envVars := map[string]string{
			"TEST_DATABASE_URL":        "postgresql://tokio:tokio@localhost:5432/tokio_test",
			"DATABASE_URL":             "postgresql://tokio:tokio@localhost:5432/tokio_test",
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
		}
		for k, v := range envVars {
			if os.Getenv(k) == "" {
				os.Setenv(k, v)
			}
		}
		config.Load()
	})
}

func ZeroEmbedding() pgvector.HalfVector {
	vec := make([]float32, 512)
	vec[0] = 0.001
	return pgvector.NewHalfVector(vec)
}

func SetupTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	InitTestEnv()

	pgURL := os.Getenv("TEST_DATABASE_URL")
	if pgURL == "" {
		pgURL = os.Getenv("DATABASE_URL")
	}
	if pgURL == "" {
		pgURL = "postgresql://tokio:tokio@localhost:5432/tokio_test"
	}

	db, err := gorm.Open(postgres.Open(pgURL), &gorm.Config{
		Logger:         logger.Default.LogMode(logger.Silent),
		TranslateError: true,
	})
	if err != nil {
		t.Skipf("PostgreSQL database unavailable at %s: %v (run via docker-compose.test.yml)", pgURL, err)
		return nil
	}

	var migrateErr error
	migrateOnce.Do(func() {
		_ = db.Exec("CREATE EXTENSION IF NOT EXISTS vector")
		migrateErr = db.AutoMigrate(
			&models.User{},
			&models.Region{},
			&models.Store{},
			&models.Product{},
			&models.Event{},
			&models.Feature{},
			&models.Pack{},
			&models.Wallet{},
			&models.Transaction{},
			&models.WardrobeItem{},
			&models.PaymentHistory{},
			&models.PriceHistory{},
			&models.PriceAlert{},
			&models.Comment{},
			&models.Session{},
			&models.VerificationToken{},
			&models.PasswordResetToken{},
			&models.Setting{},
			&models.ScraperStore{},
		)
	})
	if migrateErr != nil {
		t.Fatalf("failed to migrate PostgreSQL test database: %v", migrateErr)
	}

	CleanDB(db)

	return db
}

func CleanDB(db *gorm.DB) {
	tables := []string{
		"price_alerts", "comments", "events", "transactions", "wallets",
		"wardrobe_items", "payment_histories", "price_histories",
		"verification_tokens", "password_reset_tokens", "sessions",
		"products", "stores", "features", "packs", "settings",
		"scraper_stores", "regions", "users",
	}
	for _, table := range tables {
		_ = db.Exec("TRUNCATE TABLE " + table + " RESTART IDENTITY CASCADE;").Error
	}
}

func SetupRouter(db *gorm.DB) *gin.Engine {
	r := gin.New()
	r.Use(func(ctx *gin.Context) {
		ctx.Set("db", db)
		ctx.Next()
	})
	return r
}

func CreateTestUser(db *gorm.DB, email string, role string) models.User {
	u := models.User{Name: "Test User", Email: email, Verified: true, Role: role}
	db.Create(&u)
	return u
}

func CreateTestStore(db *gorm.DB, domain string) models.Store {
	st := models.Store{Domain: domain, Name: "Test Store"}
	db.Create(&st)
	return st
}

func CreateTestProduct(db *gorm.DB, storeID uint, id string) models.Product {
	vec := ZeroEmbedding()
	p := models.Product{
		ID:           id,
		Title:        "Test Product " + id,
		Price:        100.0,
		Currency:     "USD",
		URL:          "https://example.com/" + id,
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      storeID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	db.Create(&p)
	return p
}

