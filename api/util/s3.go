package util

import (
	"api/config"
	"context"
	"fmt"
	"io"
	"log/slog"
	"sync"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

var (
	cli  *minio.Client
	once sync.Once
)

func s3() *minio.Client {
	once.Do(func() {
		cfg := config.Get()
		if cfg.S3Endpoint == "" || cfg.S3AccessKey == "" || cfg.S3SecretKey == "" {
			slog.Error("S3 env missing (S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY)")
		}

		var err error
		cli, err = minio.New(cfg.S3Endpoint, &minio.Options{
			Creds:  credentials.NewStaticV4(cfg.S3AccessKey, cfg.S3SecretKey, ""),
			Secure: cfg.S3Secure,
		})
		if err != nil {
			slog.Error("S3 init failed", "err", err)
			return
		}
	})
	return cli
}

func Put(ctx context.Context, key string, r io.Reader, n int64, typ string) (string, error) {
	c := s3()
	if c == nil {
		return "", fmt.Errorf("S3 not init")
	}

	cfg := config.Get()
	if cfg.S3Bucket == "" || cfg.S3PublicURL == "" {
		slog.Error("S3_BUCKET or S3_PUBLIC_URL missing")
	}

	_, err := c.PutObject(ctx, cfg.S3Bucket, key, r, n, minio.PutObjectOptions{ContentType: typ})
	if err != nil {
		return "", err
	}

	return fmt.Sprintf("%s/%s", cfg.S3PublicURL, key), nil
}
