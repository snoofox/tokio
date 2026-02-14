package util

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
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
		ep := os.Getenv("S3_ENDPOINT")
		ak := os.Getenv("S3_ACCESS_KEY")
		sk := os.Getenv("S3_SECRET_KEY")

		if ep == "" || ak == "" || sk == "" {
			slog.Error("S3 env missing (S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY)")
			os.Exit(1)
		}

		secure := os.Getenv("S3_SECURE") != "false"

		var err error
		cli, err = minio.New(ep, &minio.Options{
			Creds:  credentials.NewStaticV4(ak, sk, ""),
			Secure: secure,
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

	bk := os.Getenv("S3_BUCKET")
	pub := os.Getenv("S3_PUBLIC_URL")
	if bk == "" || pub == "" {
		slog.Error("S3_BUCKET or S3_PUBLIC_URL missing")
		os.Exit(1)
	}

	_, err := c.PutObject(ctx, bk, key, r, n, minio.PutObjectOptions{ContentType: typ})
	if err != nil {
		return "", err
	}

	return fmt.Sprintf("%s/%s", pub, key), nil
}
