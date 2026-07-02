package models

import (
	"time"

	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type Plan struct {
	gorm.Model
	Name        string  `gorm:"not null;uniqueIndex"`
	AppleID     *string `gorm:"uniqueIndex"`
	GoogleID    *string `gorm:"uniqueIndex"`
	Price       float64 `gorm:"type:real;not null"`
	Currency    string  `gorm:"not null;default:'USD'"`
	Interval    string  `gorm:"not null"`
	Description string  `gorm:"type:text"`
	IsDefault   bool    `gorm:"not null;default:false"`
	Active      bool    `gorm:"not null;default:true"`
	Limits      []PlanLimit `gorm:"foreignKey:PlanID"`
}

type Feature struct {
	gorm.Model
	Key           string `gorm:"not null;uniqueIndex"`
	Name          string `gorm:"not null"`
	Description   string `gorm:"type:text"`
	ResetInterval string `gorm:"not null;default:'daily'"`
	Active        bool   `gorm:"not null;default:true"`
}

type PlanLimit struct {
	gorm.Model
	PlanID    uint    `gorm:"not null;uniqueIndex:idx_plan_feature"`
	Plan      Plan    `gorm:"foreignKey:PlanID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	FeatureID uint    `gorm:"not null;uniqueIndex:idx_plan_feature"`
	Feature   Feature `gorm:"foreignKey:FeatureID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	IsEnabled bool    `gorm:"not null;default:false"`
	Limit     int     `gorm:"not null;default:0"`
}

type UserUsage struct {
	gorm.Model
	UserID    uint      `gorm:"not null;uniqueIndex:idx_user_feature_usage"`
	User      User      `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	FeatureID uint      `gorm:"not null;uniqueIndex:idx_user_feature_usage"`
	Feature   Feature   `gorm:"foreignKey:FeatureID"`
	Count     int       `gorm:"not null;default:0"`
	ResetAt   time.Time `gorm:"not null;index"`
}

type PaymentHistory struct {
	gorm.Model
	UserID        *uint            `gorm:"index"`
	User          User             `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL;"`
	PlanID        uint             `gorm:"not null"`
	Plan          Plan `gorm:"foreignKey:PlanID"`
	Amount        float64          `gorm:"type:real;not null"`
	Currency      string           `gorm:"not null"`
	Status        string           `gorm:"not null"` // e.g., "succeeded", "failed", "refunded"
	Platform      string           `gorm:"not null"` // "apple" or "google"
	TransactionID string           `gorm:"uniqueIndex"`
	RawData       datatypes.JSON   `gorm:"type:jsonb"` // Full response for audit/debugging
}
