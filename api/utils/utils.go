package utils

import (
	"api/config"
	"encoding/json"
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
	uidStr, ok := s.(string)
	if !ok {
		return 0, false
	}
	n, err := strconv.ParseUint(uidStr, 10, 64)
	if err != nil {
		return 0, false
	}
	return uint(n), true
}


func NormalizeGender(g string) string {
	switch strings.ToLower(g) {
	case "male", "men", "m":
		return "male"
	case "female", "women", "f":
		return "female"
	case "unisex", "u":
		return "unisex"
	case "kids", "kid", "k":
		return "kids"
	case "unknown":
		return "unknown"
	case "all":
		return "All"
	default:
		return ""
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
