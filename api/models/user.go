package models

import (
	"time"

	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type User struct {
	gorm.Model
	Name            string            `gorm:"not null" json:"Name"`
	Email           string            `gorm:"uniqueIndex;not null" json:"Email"`
	Password        string            `gorm:"not null" json:"-"`
	Role            string            `gorm:"default:'user'" json:"Role"`
	Region          string            `gorm:"default:'USD'" json:"Region"`
	Avatar          string            `gorm:"default:''" json:"Avatar"`
	Pics            datatypes.JSON    `gorm:"type:jsonb" json:"Pics"`
	Age             uint8             `json:"Age"`
	Gender          string            `json:"Gender"`
	PushToken       string            `gorm:"index" json:"PushToken"`
	Notify          bool              `gorm:"default:true" json:"Notify"`
	Verified        bool              `gorm:"default:false" json:"Verified"`
	PrefScore       float64           `gorm:"default:0" json:"-"`
	Caption         string            `gorm:"type:text" json:"Caption"`
	Plan            *UserPlan         `gorm:"foreignKey:UserID" json:"Plan,omitempty"`
	Stats           *UserStats        `json:"Stats,omitempty" gorm:"-"`
	PrefsEmbeddedAt *time.Time        `json:"PrefsEmbeddedAt,omitempty"`
}

type UserStats struct {
	Likes    int64 `json:"likes"`
	Comments int64 `json:"comments"`
	Saved    int64 `json:"saved"`
}

type UserPlan struct {
	gorm.Model
	UserID            uint             `gorm:"not null;uniqueIndex"`
	User              User             `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	PlanID            uint             `gorm:"not null"`
	Plan              Plan `gorm:"foreignKey:PlanID"`
	Status            string           `gorm:"not null;index"` // e.g., "active", "cancelled", "expired", "past_due"
	ExternalID        string           `gorm:"index"`          // ID from Apple/Google
	CurrentPeriodEnd  time.Time        `gorm:"not null"`
	CancelAtPeriodEnd bool             `gorm:"not null;default:false"`
}

type Session struct {
	gorm.Model
	UserID       uint   `gorm:"not null;index;constraint:OnDelete:CASCADE"`
	RefreshToken string `gorm:"not null"`
	UserAgent    string
	ExpiresAt    time.Time
}

type VerificationToken struct {
	gorm.Model
	UserID    uint      `gorm:"not null;index;constraint:OnDelete:CASCADE"`
	Token     string    `gorm:"not null;uniqueIndex;size:64" json:"Token"`
	ExpiresAt time.Time `gorm:"not null;index" json:"ExpiresAt"`
}
