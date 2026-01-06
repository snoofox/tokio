package util

import (
	"context"
	"fmt"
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
		fmt.Printf("Redis queue error: %v\n", err)
	} else {
		fmt.Printf("Queued user %d for embedding\n", uid)
	}
	return err
}
