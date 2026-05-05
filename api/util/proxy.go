package util

import (
	"api/config"
	"encoding/json"
	"math/rand"
	"strings"
)

func ProxyImageURL(raw string) string {
	if raw == "" || strings.HasPrefix(raw, "http") {
		return raw
	}
	proxies := config.Get().ImageProxies
	if len(proxies) == 0 {
		return raw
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
