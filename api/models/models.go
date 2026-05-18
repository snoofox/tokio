package models

import (
	"time"

	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type UserStats struct {
	Likes   int64 `json:"likes"`
	Reviews int64 `json:"reviews"`
	Saved   int64 `json:"saved"`
}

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
	Caption         string            `gorm:"type:text" json:"Caption"`
	Subscription    *UserSubscription `gorm:"foreignKey:UserID" json:"Subscription,omitempty"`
	Stats           *UserStats        `json:"Stats,omitempty" gorm:"-"`
	PrefsEmbeddedAt *time.Time        `json:"PrefsEmbeddedAt,omitempty"`
}

type Session struct {
	gorm.Model
	UserID       uint   `gorm:"not null;index"`
	RefreshToken string `gorm:"not null"`
	UserAgent    string
	ExpiresAt    time.Time
}

type VerificationToken struct {
	gorm.Model
	UserID    uint      `gorm:"not null;index" json:"UserID"`
	Token     string    `gorm:"not null;uniqueIndex;size:64" json:"Token"`
	ExpiresAt time.Time `gorm:"not null;index" json:"ExpiresAt"`
}

type Region struct {
	gorm.Model
	Code        string `gorm:"uniqueIndex;not null"` // e.g., "INR", "USD"
	Name        string `gorm:"not null"`             // e.g., "India", "United States"
	CountryCode string `gorm:"index;not null"`       // e.g., "IN", "US"
}

type Event struct {
	gorm.Model
	UserID    uint   `gorm:"not null;index:idx_user_product"`
	User      User   `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ProductID string `gorm:"not null;index:idx_user_product"`
	Action    string `gorm:"not null"`
}

type Bookmark struct {
	gorm.Model
	UserID    uint    `gorm:"not null;index:idx_user_bookmark"`
	User      User    `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ProductID string  `gorm:"not null;index:idx_user_bookmark"`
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

type Review struct {
	gorm.Model
	UserID    uint          `gorm:"not null;index:idx_product_reviews"`
	User      User          `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ProductID string        `gorm:"not null;index:idx_product_reviews"`
	Product   Product       `gorm:"foreignKey:ProductID"`
	Rating    int           `gorm:"not null;check:rating >= 1 AND rating <= 5"`
	Text      string        `gorm:"type:text"`
	Status    string        `gorm:"not null;default:'pending';index:idx_review_status"` // pending, approved, rejected
	Images    []ReviewImage `gorm:"foreignKey:ReviewID"`
}

type ReviewImage struct {
	gorm.Model
	ReviewID uint   `gorm:"not null;index"`
	URL      string `gorm:"not null"`
}

type ReviewReply struct {
	gorm.Model
	UserID   uint          `gorm:"not null;index"`
	User     User          `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ReviewID uint          `gorm:"not null;index"`
	Review   Review        `gorm:"foreignKey:ReviewID"`
	Text     string        `gorm:"not null;type:text"`
	ParentID *uint         `gorm:"index:idx_parent_reply"`
	Parent   *ReviewReply  `gorm:"foreignKey:ParentID"`
	Replies  []ReviewReply `gorm:"foreignKey:ParentID"`
}

type Product struct {
	ID             string         `gorm:"primaryKey"`
	CreatedAt      time.Time      `json:"createdAt"`
	UpdatedAt      time.Time      `json:"updatedAt"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"-"`
	URL            string         `gorm:"index;not null"`
	Title          string         `gorm:"not null"`
	Brand          string         `gorm:"index"`
	Price          float64        `gorm:"type:real;not null"`
	CompareAtPrice *float64       `gorm:"type:real"`
	Currency       string         `gorm:"not null"`
	Color          string         `gorm:"index"`
	Fabric         string         `gorm:"index"`
	Fit            string         `gorm:"index"`
	Gender         string         `gorm:"index"`
	Category       string         `gorm:"index"`
	Desc           string         `gorm:"type:text"`
	Caption        string         `gorm:"type:text" json:"-"`
	Tags           datatypes.JSON `gorm:"type:jsonb;index:,type:gin"`
	Images         datatypes.JSON `gorm:"type:jsonb;index:,type:gin"`
	Available      bool           `gorm:"not null"`
	EmbeddedAt     *time.Time     `json:"-"`
	RetryAfter     *time.Time     `json:"-"`
	RetryCount     int            `gorm:"default:0" json:"-"`
	FetchAt        time.Time      `gorm:"not null" json:"-"`
	StoreID        uint           `gorm:"index" json:"-"`
	Store          *Store         `gorm:"foreignKey:StoreID" json:"Store,omitempty"`
}

type Store struct {
	gorm.Model
	Domain      string         `gorm:"uniqueIndex;not null" json:"Domain"`
	Name        string         `json:"Name"`
	Logo        string         `json:"Logo"`
	Description string         `gorm:"type:text" json:"Description"`
	Reputation  float64        `gorm:"default:0" json:"Reputation"`
	Flags       datatypes.JSON `gorm:"type:jsonb" json:"Flags"`
}

type PriceHistory struct {
	gorm.Model
	ProductID      string    `gorm:"not null;index"`
	Product        Product   `gorm:"foreignKey:ProductID"`
	Price          float64   `gorm:"type:real;not null"`
	CompareAtPrice *float64  `gorm:"type:real"`
	Available      bool      `gorm:"not null"`
	SeenAt         time.Time `gorm:"not null;default:now()"`
}

func (PriceHistory) TableName() string {
	return "price_history"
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

type PriceAlert struct {
	gorm.Model
	UserID      uint    `gorm:"not null;index:idx_user_alert"`
	User        User    `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ProductID   string  `gorm:"not null;index:idx_user_alert"`
	Product     Product `gorm:"foreignKey:ProductID"`
	TargetPrice float64 `gorm:"type:real;not null"`
	IsActive    bool    `gorm:"default:true"`
}
