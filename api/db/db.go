package db

import (
	"api/models"
	"log/slog"
	"os"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func GetDB() *gorm.DB {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		slog.Error("DATABASE_URL environment variable is not set")
		os.Exit(1)
	}

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		slog.Error("gorm.Open failed", "error", err)
		os.Exit(1)
	}

	db.AutoMigrate(
		&models.User{},
		&models.Region{},
		&models.Product{},
		&models.Event{},
		&models.Bookmark{},
		&models.Comment{},
		&models.RateLimit{},
		&models.WardrobeItem{},
		&models.SubscriptionPlan{},
		&models.UserSubscription{},
		&models.PaymentHistory{},
	)
	return db
}
