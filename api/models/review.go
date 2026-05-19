package models

import "gorm.io/gorm"

type Review struct {
	gorm.Model
	UserID    uint          `gorm:"not null;index;constraint:OnDelete:CASCADE"`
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
	ReviewID uint   `gorm:"not null;index;constraint:OnDelete:CASCADE"`
	URL      string `gorm:"not null"`
}

type ReviewReply struct {
	gorm.Model
	UserID   uint          `gorm:"not null;index"`
	User     User          `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	ReviewID uint          `gorm:"not null;index;constraint:OnDelete:CASCADE"`
	Review   Review        `gorm:"foreignKey:ReviewID"`
	Text     string        `gorm:"not null;type:text"`
	ParentID *uint         `gorm:"index:idx_parent_reply"`
	Parent   *ReviewReply  `gorm:"foreignKey:ParentID"`
	Replies  []ReviewReply `gorm:"foreignKey:ParentID"`
}
