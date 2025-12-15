package models

import (
	"time"

	"gorm.io/gorm"
)

type User struct {
	gorm.Model
	Name     string `gorm:"not null"`
	Email    string `gorm:"uniqueIndex;not null"`
	Password string `gorm:"not null"`
	Pic      string
	Age      uint8
	Gender   string
	Pref     JSONB `gorm:"type:text"`
}

type Event struct {
	gorm.Model
	UserID    uint   `gorm:"not null;index:idx_user_product"`
	User      User   `gorm:"foreignKey:UserID"`
	ProductID uint   `gorm:"not null;index:idx_user_product"`
	Action    string `gorm:"not null"`
}

type Bookmark struct {
	gorm.Model
	UserID    uint    `gorm:"not null;index:idx_user_bookmark"`
	User      User    `gorm:"foreignKey:UserID"`
	ProductID uint    `gorm:"not null;index:idx_user_bookmark"`
	Product   Product `gorm:"foreignKey:ProductID"`
}

type Comment struct {
	gorm.Model
	UserID    uint    `gorm:"not null;index:idx_product_comments"`
	User      User    `gorm:"foreignKey:UserID"`
	ProductID uint    `gorm:"not null;index:idx_product_comments"`
	Product   Product `gorm:"foreignKey:ProductID"`
	Text      string  `gorm:"not null;type:text"`
}

type Product struct {
	gorm.Model
	URL   string `gorm:"uniqueIndex;not null"`
	Title string `gorm:"not null"`
	Price string `gorm:"not null"`

	Color    string `gorm:"index"`
	Fabric   string `gorm:"index"`
	Fit      string `gorm:"index"`
	Category string `gorm:"index"`

	Details JSONB `gorm:"type:text"`
	Offers  JSONB `gorm:"type:text"`
	Images  JSONB `gorm:"type:text"`

	FetchAt time.Time `gorm:"not null"`
}
