package util

import (
	"api/config"
	"api/models"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"gorm.io/datatypes"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type ScrapedProduct struct {
	ID             string   `json:"id"`
	URL            string   `json:"url"`
	Title          string   `json:"title"`
	Brand          string   `json:"brand"`
	Price          float64  `json:"price"`
	CompareAtPrice *float64 `json:"compare_at_price"`
	Currency       string   `json:"currency"`
	Color          string   `json:"color"`
	Fabric         string   `json:"fabric"`
	Fit            string   `json:"fit"`
	Gender         string   `json:"gender"`
	Category       string   `json:"category"`
	Desc           string   `json:"desc"`
	Tags           []string `json:"tags"`
	Images         []string `json:"images"`
	Available      bool     `json:"available"`
}

func PullScraper(ctx context.Context, db *gorm.DB) {
	cfg := config.Get()
	client := &http.Client{Timeout: 30 * time.Second}
	ackURL := cfg.ScraperURL + "/products/ack"
	for {
		select {
		case <-ctx.Done():
			return
		default:
		}

		offset := 0
		for {
			reqURL := fmt.Sprintf("%s/products?offset=%d&limit=500", cfg.ScraperURL, offset)
			req, err := http.NewRequestWithContext(ctx, "GET", reqURL, nil)
			if err != nil {
				slog.Error("pull_scraper_req_init_err", "err", err)
				break
			}
			req.Header.Set("X-API-Key", cfg.ScraperAPIKey)

			resp, err := client.Do(req)
			if err != nil {
				if ctx.Err() == nil {
					slog.Error("pull_scraper_req_err", "err", err)
				}
				break
			}
			if resp.StatusCode != http.StatusOK {
				slog.Error("pull_scraper_status_err", "status", resp.StatusCode)
				resp.Body.Close()
				break
			}
			var items []ScrapedProduct
			if err := json.NewDecoder(resp.Body).Decode(&items); err != nil {
				slog.Error("pull_scraper_decode_err", "err", err)
				resp.Body.Close()
				break
			}
			resp.Body.Close()
			if len(items) == 0 {
				break
			}
			now := time.Now()
			var ps []models.Product
			for _, item := range items {
				p := models.Product{
					ID:             item.ID,
					URL:            item.URL,
					Title:          item.Title,
					Brand:          item.Brand,
					Price:          item.Price,
					CompareAtPrice: item.CompareAtPrice,
					Currency:       item.Currency,
					Color:          item.Color,
					Fabric:         item.Fabric,
					Fit:            item.Fit,
					Gender:         item.Gender,
					Category:       item.Category,
					Desc:           item.Desc,
					Available:      item.Available,
					FetchAt:        now,
					UpdatedAt:      now,
				}
				if item.Tags != nil {
					if b, err := json.Marshal(item.Tags); err == nil {
						p.Tags = datatypes.JSON(b)
					}
				}
				if item.Images != nil {
					if b, err := json.Marshal(item.Images); err == nil {
						p.Images = datatypes.JSON(b)
					}
				}
				ps = append(ps, p)
			}
			if err := db.Clauses(clause.OnConflict{
				Columns: []clause.Column{{Name: "id"}},
				DoUpdates: clause.AssignmentColumns([]string{
					"url", "title", "brand", "price", "compare_at_price", "currency",
					"color", "fabric", "fit", "gender", "category", "desc", "tags",
					"images", "available", "fetch_at", "updated_at", "embedded_at",
				}),
			}).Create(&ps).Error; err != nil {
				slog.Error("pull_scraper_upsert_err", "err", err)
				break
			}
			slog.Info("pull_scraper_success", "count", len(ps), "offset", offset)
			var ids []string
			for _, p := range ps {
				ids = append(ids, p.ID)
			}
			// map[string]any used for JSON payload
			payload, _ := json.Marshal(map[string]any{"product_ids": ids})
			req, err = http.NewRequestWithContext(ctx, "POST", ackURL, bytes.NewBuffer(payload))
			if err != nil {
				slog.Error("pull_scraper_ack_req_err", "err", err)
			} else {
				req.Header.Set("Content-Type", "application/json")
				req.Header.Set("X-API-Key", cfg.ScraperAPIKey)
				r, err := client.Do(req)
				if err != nil {
					if ctx.Err() == nil {
						slog.Error("pull_scraper_ack_err", "err", err)
					}
				} else {
					if r.StatusCode != http.StatusOK {
						slog.Error("pull_scraper_ack_status_err", "status", r.StatusCode)
					}
					r.Body.Close()
				}
			}
			offset += len(items)
		}

		select {
		case <-ctx.Done():
			return
		case <-time.After(1 * time.Hour):
		}
	}
}
