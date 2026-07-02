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
	JWTSecret              string
	S3Endpoint             string
	S3AccessKey            string
	S3SecretKey            string
	S3Secure               bool
	S3Bucket               string
	S3PublicURL            string
	QdrantURL              string
	QdrantAPIKey           string
	QdrantPort             int
	QdrantHTTPS            bool
	FirebaseServiceAccount string
	CFAccountID            string
	CFToken                string
	ResendAPIKey           string
	BackendURL             string
	FrontendURL            string
	ImageProxies           []string
	GoogleClientID         string
	GooglePackageName      string
	GooglePubSubAudience   string
	ModalCaptionURL        string
	ModalKey               string
	ModalSecret            string
}

var cfg *Config

func Load() (*Config, error) {
	cfg = &Config{
		AppEnv:                 getEnv("APP_ENV", "prod"),
		Port:                   getEnv("PORT", "5002"),
		DatabaseURL:            os.Getenv("DATABASE_URL"),
		JWTSecret:              os.Getenv("JWT_SECRET"),
		S3Endpoint:             os.Getenv("S3_ENDPOINT"),
		S3AccessKey:            os.Getenv("S3_ACCESS_KEY"),
		S3SecretKey:            os.Getenv("S3_SECRET_KEY"),
		S3Secure:               getEnvBool("S3_SECURE", true),
		S3Bucket:               os.Getenv("S3_BUCKET"),
		S3PublicURL:            os.Getenv("S3_PUBLIC_URL"),
		QdrantURL:              os.Getenv("QDRANT_URL"),
		QdrantAPIKey:           os.Getenv("QDRANT_API_KEY"),
		QdrantPort:             getEnvInt("QDRANT_PORT", 6333),
		QdrantHTTPS:            getEnvBool("QDRANT_HTTPS", true),
		FirebaseServiceAccount: os.Getenv("FIREBASE_SERVICE_ACCOUNT"),
		CFAccountID:            os.Getenv("CF_ACC_ID"),
		CFToken:                os.Getenv("CF_TOKEN"),
		ResendAPIKey:           os.Getenv("RESEND_API_KEY"),
		BackendURL:             os.Getenv("BACKEND_URL"),
		FrontendURL:            getEnv("FRONTEND_URL", "https://web.trytokio.in"),
		ImageProxies:           getEnvSlice("IMAGE_PROXIES", nil),
		GoogleClientID:         os.Getenv("GOOGLE_CLIENT_ID"),
		GooglePackageName:      os.Getenv("GOOGLE_PACKAGE_NAME"),
		GooglePubSubAudience:   os.Getenv("GOOGLE_PUBSUB_AUDIENCE"),
		ModalCaptionURL:        os.Getenv("MODAL_CAPTION_URL"),
		ModalKey:               os.Getenv("MODAL_KEY"),
		ModalSecret:            os.Getenv("MODAL_SECRET"),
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
		"DATABASE_URL":             c.DatabaseURL,
		"JWT_SECRET":               c.JWTSecret,
		"S3_ENDPOINT":              c.S3Endpoint,
		"S3_ACCESS_KEY":            c.S3AccessKey,
		"S3_SECRET_KEY":            c.S3SecretKey,
		"S3_BUCKET":                c.S3Bucket,
		"S3_PUBLIC_URL":            c.S3PublicURL,
		"QDRANT_URL":               c.QdrantURL,
		"QDRANT_API_KEY":           c.QdrantAPIKey,
		"FIREBASE_SERVICE_ACCOUNT": c.FirebaseServiceAccount,
		"CF_ACC_ID":                c.CFAccountID,
		"CF_TOKEN":                 c.CFToken,
		"RESEND_API_KEY":           c.ResendAPIKey,
		"BACKEND_URL":              c.BackendURL,
		"GOOGLE_CLIENT_ID":         c.GoogleClientID,
		"GOOGLE_PACKAGE_NAME":      c.GooglePackageName,
		"GOOGLE_PUBSUB_AUDIENCE":   c.GooglePubSubAudience,
		"MODAL_CAPTION_URL":        c.ModalCaptionURL,
		"MODAL_KEY":                c.ModalKey,
		"MODAL_SECRET":             c.ModalSecret,
	}

	var missing []string
	for name, val := range required {
		if val == "" {
			missing = append(missing, name)
		}
	}

	if len(missing) > 0 {
		return fmt.Errorf("missing required environment variables: %v", missing)
	}

	return nil
}

func IsDevEnv() bool {
	return os.Getenv("APP_ENV") == "dev"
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
