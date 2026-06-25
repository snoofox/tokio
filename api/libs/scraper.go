package libs

import (
	"api/config"
	"api/models"
	"api/utils"
	"context"
	"encoding/json"
	"log/slog"
	"net/url"
	"reflect"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/lib/pq"
	"github.com/qdrant/go-client/qdrant"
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
	Category       string   `json:"category"`
	Desc           string   `json:"desc"`
	Tags           []string `json:"tags"`
	Images         []string `json:"images"`
	Available      bool     `json:"available"`
}

func ScraperConsumer(db *gorm.DB, qd *qdrant.Client) {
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

	for {
		select {
		case <-listener.Notify:
			drain(db, qd)
		case <-time.After(time.Minute):
			// Fallback periodic poll to ensure no events are missed
			drain(db, qd)
		}
	}
}

func drain(db *gorm.DB, qd *qdrant.Client) {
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
							if err := upsert(tx, qd, item); err != nil {
								slog.Error("upsert_product_err", "id", item.ID, "err", err)
							}
						} else {
							slog.Error("decode_product_err", "err", err)
						}
					}
				}
				// Always delete the event so it never blocks the queue
				tx.Delete(&ev)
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

func upsert(db *gorm.DB, qd *qdrant.Client, item product) error {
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
	isNew := db.Unscoped().
		Select("title, gender, category, currency, price").
		Where("id = ?", item.ID).
		First(&old).Error != nil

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
		FetchAt:        time.Now(),
		StoreID:        store.ID,
	}
	if b, err := json.Marshal(item.Tags); err == nil {
		p.Tags = datatypes.JSON(b)
	}
	if b, err := json.Marshal(item.Images); err == nil {
		p.Images = datatypes.JSON(b)
	}

	err := db.Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "id"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"url", "title", "brand", "price", "compare_at_price", "currency",
			"color", "fabric", "fit", "gender", "category", "desc", "tags",
			"images", "available", "fetch_at", "updated_at", "store_id", "deleted_at",
		}),
	}).Create(&p).Error

	if err != nil || isNew {
		return err
	}

	if old.Title != item.Title {
		db.Model(&models.Product{}).Where("id = ?", item.ID).Update("embedded_at", nil)
	}

	oldMeta := struct {
		Gender   string
		Category string
		Currency string
		Price    float64
	}{old.Gender, old.Category, old.Currency, old.Price}

	newMeta := struct {
		Gender   string
		Category string
		Currency string
		Price    float64
	}{item.Gender, item.Category, item.Currency, item.Price}

	if !reflect.DeepEqual(oldMeta, newMeta) && qd != nil {
		qid := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(item.ID)).String()
		_, err := qd.SetPayload(context.Background(), &qdrant.SetPayloadPoints{
			CollectionName: "products",
			PointsSelector: qdrant.NewPointsSelector(qdrant.NewIDUUID(qid)),
			Payload: map[string]*qdrant.Value{
				"gender":   qdrant.NewValueString(item.Gender),
				"category": qdrant.NewValueString(item.Category),
				"currency": qdrant.NewValueString(item.Currency),
				"price":    qdrant.NewValueDouble(item.Price),
			},
		})
		if err != nil {
			slog.Warn("scraper_qdrant_patch_err", "id", item.ID, "err", err)
		}
	}

	return nil
}
