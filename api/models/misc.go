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
	UserID    uint   `gorm:"not null;uniqueIndex:idx_uniq_event,priority:1;index:idx_user_action,priority:1"`
	User      User   `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ProductID string `gorm:"not null;uniqueIndex:idx_uniq_event,priority:2"`
	Action    string `gorm:"not null;uniqueIndex:idx_uniq_event,priority:3;index:idx_user_action,priority:2"`
}

type WardrobeItem struct {
	gorm.Model
	UserID   uint   `gorm:"not null;index"`
	User     User   `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	Image    string `gorm:"not null"`
	Title    string `gorm:"not null"`
	Category string `gorm:"index"`
}

// Setting is a key/value store for runtime-tunable config (e.g. signup_credits).
// Generic so new knobs don't require schema changes.
type Setting struct {
	gorm.Model
	Key   string `gorm:"not null;uniqueIndex"`
	Value string `gorm:"not null"`
}
