package libs

import (
	"api/config"
	"api/models"
	"api/utils"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"strings"
	"time"

	"github.com/lib/pq"
	"gorm.io/datatypes"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type envelope struct {
	Type string          `json:"type"`
	Data json.RawMessage `json:"data"`
}

type product struct {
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
	Desc           string   `json:"desc"`
	Tags           []string `json:"tags"`
	Images         []string `json:"images"`
	Available      bool     `json:"available"`
}

func ScraperConsumer(ctx context.Context, db *gorm.DB) {
	cfg := config.Get()

	reportProblem := func(ev pq.ListenerEventType, err error) {
		if err != nil {
			slog.Error("scraper_consumer_listener_err", "err", err)
		}
	}

	listener := pq.NewListener(cfg.DatabaseURL, 10*time.Second, time.Minute, reportProblem)
	err := listener.Listen("scraper_event")
	if err != nil {
		slog.Error("scraper_consumer_listen_err", "err", err)
		return
	}
	defer listener.Close()

	for {
		select {
		case <-listener.Notify:
			drain(db)
		case <-time.After(time.Minute):
			// Fallback periodic poll to ensure no events are missed
			drain(db)
		case <-ctx.Done():
			return
		}
	}
}

func drain(db *gorm.DB) {
	for {
		var events []models.ScraperEvent

		err := db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"}).Limit(100).Find(&events).Error; err != nil {
				return err
			}
			if len(events) == 0 {
				return nil
			}

			for _, ev := range events {
				var env envelope
				if err := json.Unmarshal(ev.Payload, &env); err == nil && env.Type != "" {
					switch env.Type {

					case "product":
						var item product
						if err := json.Unmarshal(env.Data, &item); err == nil {
							spName := fmt.Sprintf("sp_%d", ev.ID)
							tx.SavePoint(spName)
							if err := upsert(tx, item); err != nil {
								slog.Error("upsert_product_err", "id", item.ID, "err", err)
								tx.RollbackTo(spName)
							}
						} else {
							slog.Error("decode_product_err", "err", err)
						}
					}
				}
				if err := tx.Delete(&ev).Error; err != nil {
					slog.Error("delete_event_err", "id", ev.ID, "err", err)
				}
			}
			return nil
		})

		if err != nil {
			slog.Error("scraper_drain_err", "err", err)
			return
		}
		if len(events) == 0 {
			return
		}
	}
}

func upsert(db *gorm.DB, item product) error {
	item.Gender = utils.NormalizeGender(item.Gender)

	domain := ""
	if u, err := url.Parse(item.URL); err == nil {
		domain = strings.ToLower(u.Hostname())
	}
	if domain == "" {
		return gorm.ErrRecordNotFound
	}

	var store models.Store
	if err := db.Where(models.Store{Domain: domain}).FirstOrCreate(&store).Error; err != nil {
		return err
	}

	var old models.Product
	err := db.Unscoped().
		Select("title, gender, category, currency, price, deleted_at, status").
		Where("id = ?", item.ID).
		First(&old).Error

	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	isNew := errors.Is(err, gorm.ErrRecordNotFound)

	if !isNew && (old.DeletedAt.Valid || old.Status == "Rejected") {
		return nil
	}

	avgPrice := item.Price
	p := models.Product{
		ID:             item.ID,
		URL:            item.URL,
		Title:          item.Title,
		Brand:          item.Brand,
		Price:          item.Price,
		CompareAtPrice: item.CompareAtPrice,
		AvgPrice:       &avgPrice,
		Currency:       item.Currency,
		Color:          item.Color,
		Fabric:         item.Fabric,
		Fit:            item.Fit,
		Gender:         item.Gender,
		Status:         "Pending",
		Desc:           item.Desc,
		Available:      item.Available,
		FetchAt:        time.Now(),
		StoreID:        store.ID,
	}

	if b, err := json.Marshal(item.Tags); err == nil {
		p.Tags = datatypes.JSON(b)
	}
	if b, err := json.Marshal(item.Images); err == nil {
		p.Images = datatypes.JSON(b)
	}

	err = db.Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "id"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"url", "title", "brand", "price", "compare_at_price", "avg_price", "currency",
			"color", "fabric", "fit", "desc", "tags",
			"images", "available", "fetch_at", "updated_at", "store_id",
		}),
	}).Omit("ImgEmbedding", "TxtEmbedding").Create(&p).Error

	if err != nil {
		return err
	}

	if !isNew {
		var newAvg *float64
		if err := db.Model(&models.PriceHistory{}).Where("product_id = ?", item.ID).Select("AVG(price)").Scan(&newAvg).Error; err != nil {
			return err
		}

		updates := map[string]any{}
		if newAvg != nil {
			updates["avg_price"] = *newAvg
		}

		if old.Title != item.Title && old.Status != "Rejected" && old.Status != "Published" {
			updates["embedded_at"] = nil
			updates["status"] = "Pending"
		}

		if len(updates) > 0 {
			if err := db.Model(&models.Product{}).Where("id = ?", item.ID).Updates(updates).Error; err != nil {
				return err
			}
		}
	}

	return nil
}
