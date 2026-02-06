package models

import (
	"time"

	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type User struct {
	gorm.Model
	Name     string         `gorm:"not null"`
	Email    string         `gorm:"uniqueIndex;not null"`
	Password string         `gorm:"not null" json:"-"`
	Pics     datatypes.JSON `gorm:"type:jsonb"`
	Age      uint8
	Gender   string
	Pref     datatypes.JSON `gorm:"type:jsonb"`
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

type WardrobeItem struct {
	gorm.Model
	UserID   uint   `gorm:"not null;index"`
	User     User   `gorm:"foreignKey:UserID"`
	Image    string `gorm:"not null"`
	Title    string `gorm:"not null"`
	Category string `gorm:"index"`
}

type Comment struct {
	gorm.Model
	UserID    uint      `gorm:"not null;index:idx_product_comments"`
	User      User      `gorm:"foreignKey:UserID"`
	ProductID uint      `gorm:"not null;index:idx_product_comments"`
	Product   Product   `gorm:"foreignKey:ProductID"`
	Text      string    `gorm:"not null;type:text"`
	ParentID  *uint     `gorm:"index:idx_parent_comments"`
	Parent    *Comment  `gorm:"foreignKey:ParentID"`
	Replies   []Comment `gorm:"foreignKey:ParentID"`
}

type Product struct {
	gorm.Model
	URL       string         `gorm:"uniqueIndex;not null"`
	Title     string         `gorm:"not null"`
	Brand     string         `gorm:"index"`
	Price     float64        `gorm:"type:real;not null"`
	Currency  string         `gorm:"not null"`
	Color     string         `gorm:"index"`
	Fabric    string         `gorm:"index"`
	Fit       string         `gorm:"index"`
	Gender    string         `gorm:"index"`
	Category  string         `gorm:"index"`
	Desc      string         `gorm:"type:text"`
	Tags      datatypes.JSON `gorm:"type:jsonb;index:,type:gin"`
	Images    datatypes.JSON `gorm:"type:jsonb;index:,type:gin"`
	Available bool           `gorm:"not null"`
	PHash     string         `gorm:"index;size:32"`
	FetchAt   time.Time      `gorm:"not null"`
}

type RateLimit struct {
	gorm.Model
	UserID    uint      `gorm:"not null;uniqueIndex"`
	User      User      `gorm:"foreignKey:UserID"`
	Count     int       `gorm:"not null;default:0"`
	ResetDate time.Time `gorm:"not null"`
}
