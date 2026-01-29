package db

import (
	"api/models"
	"database/sql"
	"log/slog"
	"os"

	_ "github.com/tursodatabase/libsql-client-go/libsql"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func GetDB() *gorm.DB {
	dsn := os.Getenv("TURSO_DB") + "?authToken=" + os.Getenv("TURSO_TOKEN")

	sqlDB, err := sql.Open("libsql", dsn)
	if err != nil {
		slog.Error("sql.Open failed", "error", err)
		os.Exit(1)
	}

	db, err := gorm.Open(sqlite.New(sqlite.Config{Conn: sqlDB}), &gorm.Config{})
	if err != nil {
		slog.Error("gorm.Open failed", "error", err)
		os.Exit(1)
	}

	if err != nil {
		slog.Error("Failed to connect database", "error", err)
		os.Exit(1)
	}

	db.AutoMigrate(&models.User{}, &models.Product{}, &models.Event{}, &models.Bookmark{}, &models.Comment{}, &models.Conversation{}, &models.Message{}, &models.RateLimit{}, &models.WardrobeItem{})
	return db
}
