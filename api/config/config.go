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
	var missing []string

	if c.DatabaseURL == "" {
		missing = append(missing, "DATABASE_URL")
	}
	if c.JWTSecret == "" {
		missing = append(missing, "JWT_SECRET")
	}
	if c.S3Endpoint == "" {
		missing = append(missing, "S3_ENDPOINT")
	}
	if c.S3AccessKey == "" {
		missing = append(missing, "S3_ACCESS_KEY")
	}
	if c.S3SecretKey == "" {
		missing = append(missing, "S3_SECRET_KEY")
	}
	if c.S3Bucket == "" {
		missing = append(missing, "S3_BUCKET")
	}
	if c.S3PublicURL == "" {
		missing = append(missing, "S3_PUBLIC_URL")
	}
	if c.AgentURL == "" {
		missing = append(missing, "AGENT_URL")
	}
	if c.QdrantURL == "" {
		missing = append(missing, "QDRANT_URL")
	}
	if c.QdrantAPIKey == "" {
		missing = append(missing, "QDRANT_API_KEY")
	}
	if c.FirebaseServiceAccount == "" {
		missing = append(missing, "FIREBASE_SERVICE_ACCOUNT")
	}

	if c.CFAccountID == "" {
		missing = append(missing, "CF_ACC_ID")
	}

	if c.CFToken == "" {
		missing = append(missing, "CF_TOKEN")
	}

	if c.EmbedURL == "" {
		missing = append(missing, "EMBED_SERVICE_URL")
	}

	if c.ResendAPIKey == "" {
		missing = append(missing, "RESEND_API_KEY")
	}

	if c.BackendURL == "" {
		missing = append(missing, "BACKEND_URL")
	}

	if c.ScraperURL == "" {
		missing = append(missing, "SCRAPER_URL")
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
