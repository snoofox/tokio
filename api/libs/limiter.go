package libs

import (
	"api/models"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type FeatureLimiter struct {
	db *gorm.DB
}

func NewFeatureLimiter(db *gorm.DB) *FeatureLimiter {
	return &FeatureLimiter{db: db}
}

type ConsumeResult struct {
	Allowed bool
	Reason  string // "gated" | "quota_exceeded"
}

func (f *FeatureLimiter) Consume(uid uint, key string) (*ConsumeResult, error) {
	planID, err := f.getUserPlanID(uid)
	if err != nil {
		return nil, err
	}

	var feat models.Feature
	if err := f.db.Where("key = ? AND active = ?", key, true).First(&feat).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return &ConsumeResult{Allowed: false, Reason: "gated"}, nil
		}
		return nil, err
	}

	var lim models.PlanLimit
	if err := f.db.Where("plan_id = ? AND feature_id = ?", planID, feat.ID).First(&lim).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return &ConsumeResult{Allowed: false, Reason: "gated"}, nil
		}
		return nil, err
	}

	if !lim.IsEnabled {
		return &ConsumeResult{Allowed: false, Reason: "gated"}, nil
	}

	now := time.Now()
	resetAt := f.getNextReset(feat.ResetInterval)
	var limitReached bool

	err = f.db.Transaction(func(tx *gorm.DB) error {
		var cur models.UserUsage
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("user_id = ? AND feature_id = ?", uid, feat.ID).First(&cur).Error; err != nil {
			if err == gorm.ErrRecordNotFound {
				cur = models.UserUsage{UserID: uid, FeatureID: feat.ID, Count: 1, ResetAt: resetAt}
				return tx.Create(&cur).Error
			}
			return err
		}

		if now.After(cur.ResetAt) {
			cur.Count = 0
			cur.ResetAt = resetAt
		}

		if cur.Count >= lim.Limit {
			limitReached = true
			return nil
		}

		cur.Count++
		return tx.Save(&cur).Error
	})

	if err != nil {
		return nil, err
	}

	if limitReached {
		return &ConsumeResult{Allowed: false, Reason: "quota_exceeded"}, nil
	}

	return &ConsumeResult{
		Allowed: true,
	}, nil
}

func (f *FeatureLimiter) Rollback(uid uint, key string) error {
	var feat models.Feature
	if err := f.db.Where("key = ? AND active = ?", key, true).First(&feat).Error; err != nil {
		return err
	}

	return f.db.Transaction(func(tx *gorm.DB) error {
		var cur models.UserUsage
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("user_id = ? AND feature_id = ?", uid, feat.ID).First(&cur).Error; err != nil {
			return err
		}

		if cur.Count > 0 {
			cur.Count--
			return tx.Save(&cur).Error
		}
		return nil
	})
}

func (f *FeatureLimiter) getUserPlanID(uid uint) (uint, error) {
	var sub models.UserPlan
	err := f.db.Where("user_id = ? AND status = ?", uid, "active").
		Where("current_period_end > ?", time.Now()).
		Order("current_period_end DESC").
		First(&sub).Error

	if err == gorm.ErrRecordNotFound {
		var def models.Plan
		if err := f.db.Where("is_default = ? AND active = ?", true, true).First(&def).Error; err != nil {
			return 0, err
		}
		return def.ID, nil
	}
	if err != nil {
		return 0, err
	}
	return sub.PlanID, nil
}

func (f *FeatureLimiter) getNextReset(interval string) time.Time {
	now := time.Now()
	switch interval {
	case "daily":
		return time.Date(now.Year(), now.Month(), now.Day()+1, 0, 0, 0, 0, now.Location())
	case "never":
		return time.Date(9999, 1, 1, 0, 0, 0, 0, now.Location())
	default:
		return time.Date(now.Year(), now.Month(), now.Day()+1, 0, 0, 0, 0, now.Location())
	}
}
