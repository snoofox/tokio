package utils

import (
	"api/config"
	"encoding/json"
	"fmt"
	"math/rand"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

func GetUID(ctx *gin.Context) (uint, bool) {
	s, ok := ctx.Get("uid")
	if !ok {
		return 0, false
	}
	n, err := strconv.ParseUint(s.(string), 10, 64)
	if err != nil {
		return 0, false
	}
	return uint(n), true
}

func ConvertUserID(id any) (uint, error) {
	switch v := id.(type) {
	case uint:
		return v, nil
	case string:
		var n uint64
		fmt.Sscanf(v, "%d", &n)
		return uint(n), nil
	default:
		return 0, fmt.Errorf("invalid user ID type: %T", v)
	}
}

func NormalizeGender(g string) string {
	switch g {
	case "male", "men":
		return "men"
	case "female", "women":
		return "women"
	case "other", "unisex":
		return "unisex"
	default:
		return ""
	}
}

func DenormalizeGender(g string) string {
	switch g {
	case "men":
		return "male"
	case "women":
		return "female"
	case "unisex":
		return "unisex"
	default:
		return g
	}
}

func ProxyImageURL(raw string) string {
	if raw == "" {
		return raw
	}
	proxies := config.Get().ImageProxies
	if len(proxies) == 0 {
		return raw
	}

	for _, p := range proxies {
		if strings.HasPrefix(raw, p) {
			return raw
		}
	}

	proxy := proxies[rand.Intn(len(proxies))]
	return proxy + raw
}

func ProxyImagesJSON(data []byte) []byte {
	if len(data) == 0 {
		return data
	}
	var arr []string
	if err := json.Unmarshal(data, &arr); err != nil {
		return data
	}
	for i, u := range arr {
		arr[i] = ProxyImageURL(u)
	}
	out, _ := json.Marshal(arr)
	return out
}

func GetExt(mime string) (string, bool) {
	switch strings.ToLower(mime) {
	case "image/jpeg", "image/jpg":
		return ".jpg", true
	case "image/png":
		return ".png", true
	case "image/webp":
		return ".webp", true
	default:
		return "", false
	}
}
