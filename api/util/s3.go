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

		var err error
		cli, err = minio.New(ep, &minio.Options{
			Creds:  credentials.NewStaticV4(ak, sk, ""),
			Secure: true,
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
	if bk == "" {
		slog.Error("S3_BUCKET missing")
		os.Exit(1)
	}

	_, err := c.PutObject(ctx, bk, key, r, n, minio.PutObjectOptions{ContentType: typ})
	if err != nil {
		return "", err
	}

	ep := os.Getenv("S3_ENDPOINT")
	return fmt.Sprintf("https://%s.%s/%s", bk, ep, key), nil
}
