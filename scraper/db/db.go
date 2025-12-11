package db

import (
	"database/sql"
	"log"
	"os"
	"tokio/models"

	_ "github.com/tursodatabase/libsql-client-go/libsql"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func GetDB() *gorm.DB {
	dsn := os.Getenv("TURSO_DB") + "?authToken=" + os.Getenv("TURSO_TOKEN")

	sqlDB, err := sql.Open("libsql", dsn)
	if err != nil {
		log.Fatalln("sql.Open:", err)
	}

	db, err := gorm.Open(sqlite.New(sqlite.Config{Conn: sqlDB}), &gorm.Config{})
	if err != nil {
		log.Fatalln("gorm.Open:", err)
	}

	db.AutoMigrate(&models.Product{}, &models.Job{})
	return db
}
