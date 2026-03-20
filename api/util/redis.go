package util

import (
	"api/config"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/redis/go-redis/v9"
)

var rdb *redis.Client

func getRedis() *redis.Client {
	if rdb == nil {
		opt, err := redis.ParseURL(config.Get().RedisAddr)
		if err != nil {
			panic(fmt.Sprintf("failed to parse redis url: %v", err))
		}
		rdb = redis.NewClient(opt)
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

func QueueProductEmbedding(ctx context.Context, pid string) error {
	err := getRedis().LPush(ctx, "queue", pid).Err()
	if err != nil {
		slog.Error("Redis queue error", "error", err)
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

func PutSearchVec(ctx context.Context, token string, vec []float32) error {
	b, err := json.Marshal(vec)
	if err != nil {
		return err
	}
	return getRedis().Set(ctx, "sv:"+token, b, 5*time.Minute).Err()
}

func GetSearchVec(ctx context.Context, token string) ([]float32, error) {
	b, err := getRedis().Get(ctx, "sv:"+token).Bytes()
	if err != nil {
		return nil, err
	}
	var vec []float32
	return vec, json.Unmarshal(b, &vec)
}

func RateLimit(ctx context.Context, key string, cooldown time.Duration) (remaining int, err error) {
	client := getRedis()
	ttl := client.TTL(ctx, key).Val()
	if ttl > 0 {
		return int(ttl.Seconds()) + 1, nil
	}
	err = client.Set(ctx, key, "1", cooldown).Err()
	return 0, err
}
