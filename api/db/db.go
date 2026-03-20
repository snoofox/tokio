package db

import (
	"api/config"
	"api/models"
	"log/slog"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func GetDB() *gorm.DB {
	cfg := config.Get()
	if cfg.DatabaseURL == "" {
		slog.Error("DATABASE_URL environment variable is not set")
	}

	db, err := gorm.Open(postgres.Open(cfg.DatabaseURL), &gorm.Config{})
	if err != nil {
		slog.Error("gorm.Open failed", "error", err)
	}

	db.AutoMigrate(
		&models.User{},
		&models.Region{},
		&models.Product{},
		&models.Event{},
		&models.Bookmark{},
		&models.Feature{},
		&models.PlanFeatureLimit{},
		&models.UserFeatureUsage{},
		&models.WardrobeItem{},
		&models.SubscriptionPlan{},
		&models.UserSubscription{},
		&models.PaymentHistory{},
		&models.PriceHistory{},
		&models.PriceAlert{},
		&models.Review{},
		&models.ReviewImage{},
		&models.ReviewReply{},
		&models.VerificationToken{},
	)

	ensureTriggers(db)

	return db
}

func ensureTriggers(db *gorm.DB) {
	slog.Info("ensuring database triggers")

	sql := `
	CREATE OR REPLACE FUNCTION record_price_history()
	RETURNS TRIGGER AS $$
	BEGIN
		IF (TG_OP = 'INSERT') OR (OLD.price IS DISTINCT FROM NEW.price) OR (OLD.available IS DISTINCT FROM NEW.available) THEN
			INSERT INTO price_history (product_id, price, compare_at_price, available, seen_at, created_at, updated_at)
			VALUES (NEW.id, NEW.price, NEW.compare_at_price, NEW.available, NOW(), NOW(), NOW());
		END IF;
		RETURN NEW;
	END;
	$$ LANGUAGE plpgsql;

	CREATE OR REPLACE FUNCTION notify_price_drop()
	RETURNS TRIGGER AS $$
	BEGIN
		IF (TG_OP = 'UPDATE' AND OLD.price > NEW.price) THEN
			PERFORM pg_notify('price_drop', json_build_object('id', NEW.id, 'price', NEW.price, 'currency', NEW.currency, 'title', NEW.title)::text);
		END IF;
		RETURN NEW;
	END;
	$$ LANGUAGE plpgsql;

	DO $$
	BEGIN
		IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trig_price_history') THEN
			CREATE TRIGGER trig_price_history
			AFTER INSERT OR UPDATE ON products
			FOR EACH ROW
			EXECUTE FUNCTION record_price_history();
		END IF;

		IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trig_price_drop') THEN
			CREATE TRIGGER trig_price_drop
			AFTER UPDATE ON products
			FOR EACH ROW
			EXECUTE FUNCTION notify_price_drop();
		END IF;
	END $$;
	`

	if err := db.Exec(sql).Error; err != nil {
		slog.Error("failed to ensure triggers", "err", err)
	}
}
