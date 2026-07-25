package models

import (
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type Feature struct {
	gorm.Model
	Key         string `gorm:"not null;uniqueIndex"`
	Name        string `gorm:"not null"`
	Description string `gorm:"type:text"`
	CostPerUse  int    `gorm:"not null;default:1"`
	Active      bool   `gorm:"not null;default:true"`
}

type Pack struct {
	gorm.Model
	Name     string  `gorm:"not null"`
	Credits  int     `gorm:"not null"`
	Price    float64 `gorm:"type:numeric(10,2);not null"`
	Currency string  `gorm:"not null;default:'USD'"`
	AppleID  *string `gorm:"uniqueIndex"`
	GoogleID *string `gorm:"uniqueIndex"`
	Active   bool    `gorm:"not null;default:true"`
}

type Wallet struct {
	gorm.Model
	UserID  uint `gorm:"not null;uniqueIndex"`
	User    User `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	Balance int  `gorm:"not null;default:0"`
}

type Transaction struct {
	gorm.Model
	UserID uint   `gorm:"not null;index"`
	User   User   `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL;"`
	Delta  int    `gorm:"not null"` // positive = credit, negative = debit
	Kind   string `gorm:"not null"` // "purchase" | "spend" | "refund" | "grant"
	Ref    string `gorm:"index"`
}

type PaymentHistory struct {
	gorm.Model
	UserID        *uint          `gorm:"index"`
	User          User           `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL;"`
	PackID        *uint          `gorm:"index"`
	Pack          Pack           `gorm:"foreignKey:PackID"`
	Amount        float64        `gorm:"type:numeric(10,2);not null"`
	Currency      string         `gorm:"not null"`
	Status        string         `gorm:"not null"`
	Platform      string         `gorm:"not null"`
	TransactionID string         `gorm:"uniqueIndex"`
	RawData       datatypes.JSON `gorm:"type:jsonb"`
}
