package util

import (
	"context"
	"sync"
	"time"
)

var (
	rateMu     sync.Mutex
	rateLimits = make(map[string]time.Time)
)

func RateLimit(ctx context.Context, key string, cooldown time.Duration) (remaining int, err error) {
	rateMu.Lock()
	defer rateMu.Unlock()

	now := time.Now()
	if expiry, exists := rateLimits[key]; exists && expiry.After(now) {
		return int(expiry.Sub(now).Seconds()) + 1, nil
	}

	rateLimits[key] = now.Add(cooldown)
	return 0, nil
}
