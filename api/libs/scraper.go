package libs

import (
	"api/config"
	"api/models"
	"api/utils"
	"context"
	"encoding/json"
	"log/slog"
	"math"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nats-io/nats.go"
	"github.com/nats-io/nats.go/jetstream"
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

type event struct {
	StoreID    uint  `json:"store_id"`
	CrawlStart int64 `json:"crawl_start"`
}

func ScraperConsumer(db *gorm.DB, qd *qdrant.Client) {
	cfg := config.Get()
	nc, err := nats.Connect(cfg.NatsURL, nats.Token(cfg.NatsKey))
	if err != nil {
		slog.Error("scraper_consumer_nats_err", "err", err)
		return
	}

	ctx := context.Background()
	js, err := jetstream.New(nc)
	if err != nil {
		slog.Error("scraper_consumer_js_err", "err", err)
		return
	}

	_, err = js.CreateOrUpdateStream(ctx, jetstream.StreamConfig{
		Name:     "scraper",
		Subjects: []string{"scraper.*"},
	})
	if err != nil {
		slog.Error("scraper_consumer_stream_err", "err", err)
		return
	}

	cons, err := js.CreateOrUpdateConsumer(ctx, "scraper", jetstream.ConsumerConfig{
		Durable:       "api",
		FilterSubject: "scraper.products",
		AckPolicy:     jetstream.AckExplicitPolicy,
	})
	if err != nil {
		slog.Error("scraper_consumer_create_err", "err", err)
		return
	}

	iter, err := cons.Messages()
	if err != nil {
		slog.Error("scraper_consumer_iter_err", "err", err)
		return
	}

	go func() {
		<-ctx.Done()
		iter.Stop()
	}()

	for {
		msg, err := iter.Next()
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			slog.Error("scraper_consumer_next_err", "err", err)
			return
		}
		var env envelope
		if err := json.Unmarshal(msg.Data(), &env); err != nil || env.Type == "" {
			msg.Ack()
			continue
		}

		if env.Type == "crawl_finished" {
			var e event
			if err := json.Unmarshal(env.Data, &e); err != nil {
				slog.Error("scraper_consumer_decode_err", "err", err)
				msg.Nak()
				continue
			}
			cutoff := time.Unix(e.CrawlStart, 0)
			if err := db.Model(&models.Product{}).Where("store_id = ? AND fetch_at < ?", e.StoreID, cutoff).Update("available", false).Error; err != nil {
				slog.Error("scraper_bulk_unavailable_failed", "err", err)
				msg.Nak()
				continue
			}
			slog.Info("crawl_finished_received", "store_id", e.StoreID, "cutoff", cutoff)
			msg.Ack()
			continue
		}

		if env.Type != "product" {
			msg.Ack()
			continue
		}

		var item product
		if err := json.Unmarshal(env.Data, &item); err != nil {
			slog.Error("scraper_consumer_decode_err", "err", err)
			msg.Nak()
			continue
		}
		if err := upsert(db, qd, item); err != nil {
			slog.Error("scraper_consumer_upsert_err", "id", item.ID, "err", err)
			msg.Nak()
			continue
		}
		msg.Ack()
	}
}

func upsert(db *gorm.DB, qd *qdrant.Client, item product) error {
	item.Gender = utils.NormalizeGender(item.Gender)

	var domain string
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

	var existing []models.Product
	db.Unscoped().Select("id, title, gender, category, currency, price, compare_at_price, available, deleted_at").
		Where("id = ?", item.ID).Limit(1).Find(&existing)

	now := time.Now()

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
		StoreID:        store.ID,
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

	res := db.Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "id"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"url", "title", "brand", "price", "compare_at_price", "currency",
			"color", "fabric", "fit", "gender", "category", "desc", "tags",
			"images", "available", "fetch_at", "updated_at", "store_id", "deleted_at",
		}),
	}).Create(&p)
	if res.Error != nil {
		return res.Error
	}

	isNew := len(existing) == 0
	var priceChanged, availChanged, titleChanged, metaChanged bool
	if !isNew {
		ex := existing[0]
		priceChanged = math.Abs(ex.Price-item.Price) > 1e-5*math.Max(math.Abs(ex.Price), math.Abs(item.Price))
		availChanged = ex.Available != item.Available
		titleChanged = ex.Title != item.Title
		metaChanged = ex.Gender != item.Gender || ex.Category != item.Category || ex.Currency != item.Currency
	}

	if titleChanged {
		db.Model(&models.Product{}).Where("id = ?", item.ID).Update("embedded_at", nil)
	}

	if (metaChanged || priceChanged) && qd != nil {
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

	if isNew || priceChanged || availChanged {
		db.Create(&models.PriceHistory{
			ProductID:      item.ID,
			Price:          item.Price,
			CompareAtPrice: item.CompareAtPrice,
			Available:      item.Available,
			SeenAt:         now,
		})
	}

	return nil
}
