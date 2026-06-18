package models

import "gorm.io/gorm"

type Region struct {
	gorm.Model
	Code        string `gorm:"uniqueIndex;not null"` // e.g., "INR", "USD"
	Name        string `gorm:"not null"`             // e.g., "India", "United States"
	CountryCode string `gorm:"index;not null"`       // e.g., "IN", "US"
}

type Event struct {
	gorm.Model
	UserID    uint   `gorm:"not null;uniqueIndex:idx_user_product_action"`
	User      User   `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ProductID string `gorm:"not null;uniqueIndex:idx_user_product_action"`
	Action    string `gorm:"not null;uniqueIndex:idx_user_product_action"`
}

type Bookmark struct {
	gorm.Model
	UserID    uint    `gorm:"not null;uniqueIndex:idx_user_bookmark"`
	User      User    `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ProductID string  `gorm:"not null;uniqueIndex:idx_user_bookmark"`
	Product   Product `gorm:"foreignKey:ProductID"`
}

type WardrobeItem struct {
	gorm.Model
	UserID   uint   `gorm:"not null;index"`
	User     User   `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	Image    string `gorm:"not null"`
	Title    string `gorm:"not null"`
	Category string `gorm:"index"`
}
