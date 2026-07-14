package models

import (
	"time"

	"gorm.io/datatypes"
	"gorm.io/gorm"
	"github.com/pgvector/pgvector-go"
)

type User struct {
	gorm.Model
	Name      string              `gorm:"not null" json:"Name"`
	Email     string              `gorm:"uniqueIndex;not null" json:"Email"`
	Password  string              `gorm:"not null" json:"-"`
	Provider  string              `gorm:"default:'email'" json:"Provider"`
	Role      string              `gorm:"default:'user'" json:"Role"`
	Region    string              `gorm:"default:'USD'" json:"Region"`
	Avatar    string              `gorm:"default:''" json:"Avatar"`
	Pics      datatypes.JSON      `gorm:"type:jsonb" json:"Pics"`
	Age       uint8               `json:"Age"`
	Gender    string              `json:"Gender"`
	PushToken string              `gorm:"index" json:"PushToken"`
	Notify    bool                `gorm:"default:true" json:"Notify"`
	Verified  bool                `gorm:"default:false" json:"Verified"`
	Caption   string              `gorm:"type:text" json:"Caption"`
	Plan      *UserPlan           `gorm:"foreignKey:UserID" json:"Plan,omitempty"`
	Stats     *UserStats          `json:"Stats,omitempty" gorm:"-"`
	ImgEmbedding *pgvector.HalfVector `gorm:"type:halfvec(512)" json:"-"`
	TxtEmbedding *pgvector.HalfVector `gorm:"type:halfvec(512)" json:"-"`
}

type UserStats struct {
	Likes    int64 `json:"likes"`
	Comments int64 `json:"comments"`
}

type UserPlan struct {
	gorm.Model
	UserID            uint      `gorm:"not null;uniqueIndex"`
	User              User      `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	PlanID            uint      `gorm:"not null"`
	Plan              Plan      `gorm:"foreignKey:PlanID"`
	Status            string    `gorm:"not null;index"` // "active", "cancelled", "expired", "past_due"
	ExternalID        string    `gorm:"index"`          // purchase token (Google) or transaction ID (Apple)
	CurrentPeriodEnd  time.Time `gorm:"not null"`
	CancelAtPeriodEnd bool      `gorm:"not null;default:false"`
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

type PasswordResetToken struct {
	gorm.Model
	UserID    uint      `gorm:"not null;index;constraint:OnDelete:CASCADE"`
	OTP       string    `gorm:"not null;index;size:6" json:"OTP"`
	ExpiresAt time.Time `gorm:"not null;index" json:"ExpiresAt"`
}
