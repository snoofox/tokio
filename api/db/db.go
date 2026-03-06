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
		&models.Comment{},
		&models.Feature{},
		&models.PlanFeatureLimit{},
		&models.UserFeatureUsage{},
		&models.WardrobeItem{},
		&models.SubscriptionPlan{},
		&models.UserSubscription{},
		&models.PaymentHistory{},
		&models.PriceHistory{},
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

	DO $$
	BEGIN
		IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_product_price_history') THEN
			CREATE TRIGGER trigger_product_price_history
			AFTER INSERT OR UPDATE ON products
			FOR EACH ROW
			EXECUTE FUNCTION record_price_history();
		END IF;
	END $$;
	`

	if err := db.Exec(sql).Error; err != nil {
		slog.Error("failed to ensure triggers", "err", err)
	}
}
