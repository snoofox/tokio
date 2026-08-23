package models

import (
	"time"

	"gorm.io/datatypes"
	"gorm.io/gorm"
	"github.com/pgvector/pgvector-go"
)

type Store struct {
	gorm.Model
	Domain          string         `gorm:"uniqueIndex;not null" json:"Domain"`
	Name            string         `json:"Name"`
	Logo            string         `json:"Logo"`
	Description     string         `gorm:"type:text" json:"Description"`
	Reputation      float64        `gorm:"default:0" json:"Reputation"`
	Flags           datatypes.JSON `gorm:"type:jsonb" json:"Flags"`
	PolicyCheckedAt *time.Time     `gorm:"type:timestamptz" json:"PolicyCheckedAt"`
}

type Product struct {
	ID             string         `gorm:"primaryKey"`
	CreatedAt      time.Time      `json:"CreatedAt"`
	UpdatedAt      time.Time      `json:"UpdatedAt"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"-"`
	URL            string         `gorm:"index;not null"`
	Title          string         `gorm:"not null"`
	Brand          string         `gorm:"index"`
	Price          float64        `gorm:"type:numeric(10,2);not null"`
	CompareAtPrice *float64       `gorm:"type:numeric(10,2)"`
	AvgPrice       *float64       `gorm:"type:numeric(10,2)"`
	Currency       string         `gorm:"not null"`
	Color          string         `gorm:"index"`
	Fabric         string         `gorm:"index"`
	Fit            string         `gorm:"index"`
	Gender         string         `gorm:"index"`
	Category       string         `gorm:"index"`
	Status         string         `gorm:"index;default:'Pending'"`
	Desc           string         `gorm:"type:text"`
	Caption        string         `gorm:"type:text" json:"-"`
	Tags           datatypes.JSON `gorm:"type:jsonb"`
	Images         datatypes.JSON `gorm:"type:jsonb"`
	Available      bool           `gorm:"not null"`
	EmbeddedAt     *time.Time     `json:"-"`
	RetryAfter     *time.Time     `json:"-"`
	RetryCount     int            `gorm:"default:0" json:"-"`
	FetchAt        time.Time       `gorm:"not null" json:"-"`
	StoreID        uint            `gorm:"index" json:"-"`
	Store          *Store          `gorm:"foreignKey:StoreID" json:"Store,omitempty"`
	ImgEmbedding   pgvector.HalfVector `gorm:"type:halfvec(512)" json:"-"`
	TxtEmbedding   pgvector.HalfVector `gorm:"type:halfvec(512)" json:"-"`
}

type PriceHistory struct {
	gorm.Model
	ProductID      string    `gorm:"not null;index"`
	Product        Product   `gorm:"foreignKey:ProductID"`
	Price          float64   `gorm:"type:numeric(10,2);not null"`
	SeenAt         time.Time `gorm:"not null;default:now()"`
}

func (PriceHistory) TableName() string {
	return "price_history"
}

type PriceAlert struct {
	gorm.Model
	UserID      uint    `gorm:"not null;uniqueIndex:idx_user_alert"`
	User        User    `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ProductID   string  `gorm:"not null;uniqueIndex:idx_user_alert"`
	Product     Product `gorm:"foreignKey:ProductID"`
	TargetPrice float64 `gorm:"type:numeric(10,2);not null"`
	IsActive    bool    `gorm:"default:true"`
}

type Comment struct {
	gorm.Model
	UserID      uint           `gorm:"not null;index;constraint:OnDelete:CASCADE"`
	User        User           `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ProductID   string         `gorm:"not null;index"`
	Product     Product        `gorm:"foreignKey:ProductID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	Text        string         `gorm:"not null;type:text"`
	IsReported  bool           `gorm:"default:false"`
	ReportedAt  *time.Time     `gorm:"type:timestamptz"`
	ReportedBy  datatypes.JSON `gorm:"type:jsonb"` // array of user IDs that reported
}

type ScraperEvent struct {
	ID        uint           `gorm:"primaryKey"`
	Payload   datatypes.JSON `gorm:"type:jsonb;not null"`
	CreatedAt time.Time      `gorm:"not null;default:now()"`
}
