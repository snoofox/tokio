package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	AppEnv                 string
	Port                   string
	DatabaseURL            string
	TestDatabaseURL        string
	JWTSecret              string
	S3Endpoint             string
	S3AccessKey            string
	S3SecretKey            string
	S3Secure               bool
	S3Bucket               string
	S3PublicURL            string
	AgentURL               string
	QdrantURL              string
	QdrantAPIKey           string
	QdrantPort             int
	QdrantHTTPS            bool
	FirebaseServiceAccount string
	CFAccountID            string
	CFToken                string
	EmbedURL               string
	ResendAPIKey           string
	BackendURL             string
	ImageProxies           []string
	ScraperURL             string
	ScraperAPIKey          string
}

var cfg *Config

func Load() (*Config, error) {
	cfg = &Config{
		AppEnv:                 getEnv("APP_ENV", "prod"),
		Port:                   getEnv("PORT", "5002"),
		DatabaseURL:            os.Getenv("DATABASE_URL"),
		TestDatabaseURL:        os.Getenv("TEST_DATABASE_URL"),
		JWTSecret:              os.Getenv("JWT_SECRET"),
		S3Endpoint:             os.Getenv("S3_ENDPOINT"),
		S3AccessKey:            os.Getenv("S3_ACCESS_KEY"),
		S3SecretKey:            os.Getenv("S3_SECRET_KEY"),
		S3Secure:               getEnvBool("S3_SECURE", true),
		S3Bucket:               os.Getenv("S3_BUCKET"),
		S3PublicURL:            os.Getenv("S3_PUBLIC_URL"),
		AgentURL:               os.Getenv("AGENT_URL"),
		QdrantURL:              os.Getenv("QDRANT_URL"),
		QdrantAPIKey:           os.Getenv("QDRANT_API_KEY"),
		QdrantPort:             getEnvInt("QDRANT_PORT", 6333),
		QdrantHTTPS:            getEnvBool("QDRANT_HTTPS", true),
		FirebaseServiceAccount: os.Getenv("FIREBASE_SERVICE_ACCOUNT"),
		CFAccountID:            os.Getenv("CF_ACC_ID"),
		CFToken:                os.Getenv("CF_TOKEN"),
		EmbedURL:               os.Getenv("EMBED_SERVICE_URL"),
		ResendAPIKey:           os.Getenv("RESEND_API_KEY"),
		BackendURL:             os.Getenv("BACKEND_URL"),
		ScraperURL:             os.Getenv("SCRAPER_URL"),
		ScraperAPIKey:          os.Getenv("SCRAPER_API_KEY"),
		ImageProxies:           getEnvSlice("IMAGE_PROXIES", nil),
	}

	if err := cfg.Validate(); err != nil {
		return nil, err
	}

	return cfg, nil
}

func Get() *Config {
	if cfg == nil {
		panic("config not initialized, call Load() first")
	}
	return cfg
}

func (c *Config) Validate() error {
	required := map[string]string{
		c.DatabaseURL:            "DATABASE_URL",
		c.JWTSecret:               "JWT_SECRET",
		c.S3Endpoint:             "S3_ENDPOINT",
		c.S3AccessKey:            "S3_ACCESS_KEY",
		c.S3SecretKey:            "S3_SECRET_KEY",
		c.S3Bucket:               "S3_BUCKET",
		c.S3PublicURL:            "S3_PUBLIC_URL",
		c.AgentURL:               "AGENT_URL",
		c.QdrantURL:              "QDRANT_URL",
		c.QdrantAPIKey:           "QDRANT_API_KEY",
		c.FirebaseServiceAccount: "FIREBASE_SERVICE_ACCOUNT",
		c.CFAccountID:            "CF_ACC_ID",
		c.CFToken:                "CF_TOKEN",
		c.EmbedURL:               "EMBED_SERVICE_URL",
		c.ResendAPIKey:           "RESEND_API_KEY",
		c.BackendURL:             "BACKEND_URL",
		c.ScraperURL:             "SCRAPER_URL",
		c.ScraperAPIKey:          "SCRAPER_API_KEY",
	}

	var missing []string
	for val, name := range required {
		if val == "" {
			missing = append(missing, name)
		}
	}

	if len(missing) > 0 {
		return fmt.Errorf("missing required environment variables: %v", missing)
	}

	return nil
}

func (c *Config) IsDev() bool {
	return c.AppEnv == "dev"
}

func IsDevEnv() bool {
	return os.Getenv("APP_ENV") == "dev"
}

func SetAgentURL(url string) {
	if cfg != nil {
		cfg.AgentURL = url
	}
}

func getEnv(key, defaultValue string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultValue
}

func getEnvBool(key string, defaultValue bool) bool {
	val := os.Getenv(key)
	if val == "" {
		return defaultValue
	}
	b, err := strconv.ParseBool(val)
	if err != nil {
		return defaultValue
	}
	return b
}

func getEnvInt(key string, defaultValue int) int {
	val := os.Getenv(key)
	if val == "" {
		return defaultValue
	}
	i, err := strconv.Atoi(val)
	if err != nil {
		return defaultValue
	}
	return i
}

func getEnvSlice(key string, defaultValue []string) []string {
	val := os.Getenv(key)
	if val == "" {
		return defaultValue
	}
	parts := strings.Split(val, ",")
	var res []string
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			res = append(res, trimmed)
		}
	}
	if len(res) == 0 {
		return defaultValue
	}
	return res
}
