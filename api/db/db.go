package db

import (
	"api/config"
	"api/models"
	"fmt"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func InitDB() (*gorm.DB, error) {
	cfg := config.Get()

	db, err := gorm.Open(postgres.Open(cfg.DatabaseURL), &gorm.Config{
		Logger:         logger.Default.LogMode(logger.Error),
		TranslateError: true,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to connect to database: %w", err)
	}

	if err := db.Exec("SET lock_timeout = '2min'").Error; err != nil {
		return nil, fmt.Errorf("failed to set lock_timeout: %w", err)
	}

	if err := db.Exec("CREATE EXTENSION IF NOT EXISTS vector").Error; err != nil {
		return nil, fmt.Errorf("failed to create vector extension: %w", err)
	}

	if err := db.AutoMigrate(
		&models.User{},
		&models.Region{},
		&models.Store{},
		&models.Product{},
		&models.Event{},
		&models.Feature{},
		&models.Pack{},
		&models.Wallet{},
		&models.Transaction{},
		&models.WardrobeItem{},
		&models.PaymentHistory{},
		&models.PriceHistory{},
		&models.PriceAlert{},
		&models.Comment{},
		&models.VerificationToken{},
		&models.Session{},
		&models.PasswordResetToken{},
		&models.ScraperEvent{},
		&models.Setting{},
		&models.ScraperStore{},
	); err != nil {
		return nil, fmt.Errorf("failed to migrate database: %w", err)
	}

	ftsSQL := `
	ALTER TABLE products
	ADD COLUMN IF NOT EXISTS fts_document tsvector GENERATED ALWAYS AS (
		CASE
			WHEN (deleted_at IS NOT NULL) THEN NULL::tsvector
			ELSE (
				setweight(to_tsvector('english'::regconfig, COALESCE(title, '')), 'A') ||
				setweight(to_tsvector('english'::regconfig, COALESCE(brand, '')), 'A') ||
				setweight(to_tsvector('english'::regconfig, COALESCE(category, '') || ' ' || COALESCE(color, '') || ' ' || COALESCE(fabric, '')), 'B') ||
				setweight(to_tsvector('english'::regconfig, COALESCE(caption, '')), 'D')
			)
		END
	) STORED;
	`
	if err := db.Exec(ftsSQL).Error; err != nil {
		return nil, fmt.Errorf("failed to create fts_document column: %w", err)
	}

	if err := db.Exec("CREATE INDEX IF NOT EXISTS idx_products_fts ON products USING gin(fts_document)").Error; err != nil {
		return nil, fmt.Errorf("failed to create fts_document index: %w", err)
	}

	// CONCURRENTLY: don't block scraper/embed writes while building
	// each runs as its own autocommit statement, so no explicit transaction wraps it
	if err := db.Exec("CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_img_embedding ON products USING hnsw (img_embedding halfvec_cosine_ops)").Error; err != nil {
		return nil, fmt.Errorf("failed to create products img_embedding index: %w", err)
	}
	if err := db.Exec("CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_txt_embedding ON products USING hnsw (txt_embedding halfvec_cosine_ops)").Error; err != nil {
		return nil, fmt.Errorf("failed to create products txt_embedding index: %w", err)
	}

	sql := `
	CREATE OR REPLACE FUNCTION record_price_history()
	RETURNS TRIGGER AS $$
	BEGIN
		IF NEW.deleted_at IS NULL AND ((TG_OP = 'INSERT') OR (OLD.price IS DISTINCT FROM NEW.price)) THEN
			INSERT INTO price_history (product_id, price, seen_at, created_at, updated_at)
			VALUES (NEW.id, NEW.price, NOW(), NOW(), NOW());
		END IF;
		RETURN NEW;
	END;
	$$ LANGUAGE plpgsql;

	CREATE OR REPLACE FUNCTION notify_price_drop()
	RETURNS TRIGGER AS $$
	BEGIN
		IF NEW.deleted_at IS NULL AND (TG_OP = 'UPDATE' AND OLD.price > NEW.price) THEN
			PERFORM pg_notify('price_drop', json_build_object('id', NEW.id, 'price', NEW.price, 'currency', NEW.currency, 'title', NEW.title)::text);
		END IF;
		RETURN NEW;
	END;
	$$ LANGUAGE plpgsql;

	CREATE OR REPLACE FUNCTION clean_price_history()
	RETURNS TRIGGER AS $$
	BEGIN
		IF (NEW.deleted_at IS NOT NULL OR NEW.status = 'Rejected') THEN
			DELETE FROM price_history WHERE product_id = NEW.id;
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

		IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trig_clean_price_history') THEN
			CREATE TRIGGER trig_clean_price_history
			AFTER UPDATE ON products
			FOR EACH ROW
			EXECUTE FUNCTION clean_price_history();
		END IF;
	END $$;
	`

	if err := db.Exec(sql).Error; err != nil {
		return nil, fmt.Errorf("failed to setup pg triggers: %w", err)
	}

	return db, nil
}
