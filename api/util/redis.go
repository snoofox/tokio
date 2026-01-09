package util

import (
	"context"
	"fmt"
	"log/slog"
	"os"

	"github.com/redis/go-redis/v9"
)

var rdb *redis.Client

func getRedis() *redis.Client {
	if rdb == nil {
		addr := os.Getenv("REDIS_ADDR")
		if addr == "" {
			addr = "localhost:6379"
		}
		rdb = redis.NewClient(&redis.Options{
			Addr: addr,
		})
	}
	return rdb
}

func QueueEmbedding(ctx context.Context, uid uint) error {
	err := getRedis().LPush(ctx, "user_queue", uid).Err()
	if err != nil {
		slog.Error("Redis queue error", "error", err)
	} else {
		slog.Info("Queued user for embedding", "uid", uid)
	}
	return err
}

func CheckActivity(ctx context.Context, uid uint, increment int64, threshold int64) (bool, error) {
	client := getRedis()
	key := fmt.Sprintf("user:%d:activity", uid)
	val, err := client.IncrBy(ctx, key, increment).Result()
	if err != nil {
		return false, err
	}
	if val >= threshold {
		client.Del(ctx, key)
		return true, nil
	}
	return false, nil
}
