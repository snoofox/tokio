package axios

import (
	"bufio"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
	"tokio/config"
)

type Axios struct {
	proxies []*url.URL
	client  *http.Client
}

func NewAxios(path string) (*Axios, error) {
	f, err := os.Open(path)
	if err != nil {
		// no proxies → direct connection
		return &Axios{
			proxies: nil,
			client:  &http.Client{Timeout: 30 * time.Second},
		}, nil
	}
	defer f.Close()
	var proxies []*url.URL
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" {
			continue
		}
		u, err := url.Parse(line)
		if err != nil {
			return nil, fmt.Errorf("bad proxy %q: %w", line, err)
		}
		proxies = append(proxies, u)
	}
	if err := sc.Err(); err != nil {
		return nil, err
	}
	return &Axios{
		proxies: proxies,
		client:  &http.Client{Timeout: 30 * time.Second},
	}, nil
}

func (a *Axios) Get(target string) ([]byte, error) {
	if len(a.proxies) > 0 {
		proxy := a.proxies[rand.Intn(len(a.proxies))]
		a.client.Transport = &http.Transport{Proxy: http.ProxyURL(proxy)}
	}
	req, err := http.NewRequest("GET", target, nil)
	if err != nil {
		return nil, err
	}
	for k, v := range config.HEADERS {
		req.Header.Set(k, v)
	}
	resp, err := a.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("status %d", resp.StatusCode)
	}
	return io.ReadAll(resp.Body)
}
