package models

import "gorm.io/gorm"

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
	UserID    uint   `gorm:"not null;index:idx_user_action"`
	User      User   `gorm:"foreignKey:UserID"`
	ProductID uint   `gorm:"not null;index"`
	Action    string `gorm:"not null;index:idx_user_action"`
}
