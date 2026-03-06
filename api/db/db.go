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
	return db
}
