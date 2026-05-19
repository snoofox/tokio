package models

import (
	"time"

	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type SubscriptionPlan struct {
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
}

type UserSubscription struct {
	gorm.Model
	UserID            uint             `gorm:"not null;uniqueIndex"`
	User              User             `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	PlanID            uint             `gorm:"not null"`
	Plan              SubscriptionPlan `gorm:"foreignKey:PlanID"`
	Status            string           `gorm:"not null;index"` // e.g., "active", "cancelled", "expired", "past_due"
	ExternalID        string           `gorm:"index"`          // ID from Apple/Google
	CurrentPeriodEnd  time.Time        `gorm:"not null"`
	CancelAtPeriodEnd bool             `gorm:"not null;default:false"`
}

type Feature struct {
	gorm.Model
	Key           string `gorm:"not null;uniqueIndex"`
	Name          string `gorm:"not null"`
	Description   string `gorm:"type:text"`
	ResetInterval string `gorm:"not null;default:'daily'"`
	Active        bool   `gorm:"not null;default:true"`
}

type PlanFeatureLimit struct {
	gorm.Model
	PlanID    uint             `gorm:"not null;uniqueIndex:idx_plan_feature"`
	Plan      SubscriptionPlan `gorm:"foreignKey:PlanID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	FeatureID uint             `gorm:"not null;uniqueIndex:idx_plan_feature"`
	Feature   Feature          `gorm:"foreignKey:FeatureID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	Limit     int              `gorm:"not null"`
}

type UserFeatureUsage struct {
	gorm.Model
	UserID    uint      `gorm:"not null;index:idx_user_feature_usage"`
	User      User      `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	FeatureID uint      `gorm:"not null;index:idx_user_feature_usage"`
	Feature   Feature   `gorm:"foreignKey:FeatureID"`
	Count     int       `gorm:"not null;default:0"`
	ResetAt   time.Time `gorm:"not null;index"`
}

type PaymentHistory struct {
	gorm.Model
	UserID        *uint            `gorm:"index"`
	User          User             `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL;"`
	PlanID        uint             `gorm:"not null"`
	Plan          SubscriptionPlan `gorm:"foreignKey:PlanID"`
	Amount        float64          `gorm:"type:real;not null"`
	Currency      string           `gorm:"not null"`
	Status        string           `gorm:"not null"` // e.g., "succeeded", "failed", "refunded"
	Platform      string           `gorm:"not null"` // "apple" or "google"
	TransactionID string           `gorm:"uniqueIndex"`
	RawData       datatypes.JSON   `gorm:"type:jsonb"` // Full response for audit/debugging
}
