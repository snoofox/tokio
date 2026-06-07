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

type UsageResult struct {
	Allowed   bool
	Remaining int
	Limit     int
}

func (f *FeatureLimiter) getLimit(featureKey string, userID uint) (*models.Feature, *models.PlanLimit, error) {
	planID, err := f.getUserPlanID(userID)
	if err != nil {
		return nil, nil, err
	}

	var feat models.Feature
	if err := f.db.Where("key = ? AND active = ?", featureKey, true).First(&feat).Error; err != nil {
		return nil, nil, err
	}

	var lim models.PlanLimit
	if err := f.db.Where("plan_id = ? AND feature_id = ?", planID, feat.ID).First(&lim).Error; err != nil {
		return &feat, nil, err
	}

	return &feat, &lim, nil
}

func (f *FeatureLimiter) CheckAndIncrement(uid uint, key string) (*UsageResult, error) {
	feat, lim, err := f.getLimit(key, uid)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return &UsageResult{Allowed: false}, nil
		}
		return nil, err
	}

	now := time.Now()
	resetAt := f.getNextReset(feat.ResetInterval)
	var limitReached bool
	var curCount int

	err = f.db.Transaction(func(tx *gorm.DB) error {
		var cur models.UserUsage
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("user_id = ? AND feature_id = ?", uid, feat.ID).First(&cur).Error; err != nil {
			if err == gorm.ErrRecordNotFound {
				cur = models.UserUsage{UserID: uid, FeatureID: feat.ID, Count: 1, ResetAt: resetAt}
				curCount = 1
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
		curCount = cur.Count
		return tx.Save(&cur).Error
	})

	if err != nil {
		return nil, err
	}

	if limitReached {
		return &UsageResult{Allowed: false, Remaining: 0, Limit: lim.Limit}, nil
	}

	return &UsageResult{
		Allowed:   true,
		Remaining: lim.Limit - curCount,
		Limit:     lim.Limit,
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

func (f *FeatureLimiter) GetRemainingUsage(uid uint, key string) (int, int, error) {
	_, lim, err := f.getLimit(key, uid)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return -1, -1, nil
		}
		return 0, 0, err
	}

	var cur models.UserUsage
	if err := f.db.Where("user_id = ? AND feature_id = ?", uid, lim.FeatureID).First(&cur).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return lim.Limit, lim.Limit, nil
		}
		return 0, 0, err
	}

	if time.Now().After(cur.ResetAt) {
		return lim.Limit, lim.Limit, nil
	}

	rem := max(0, lim.Limit-cur.Count)
	return rem, lim.Limit, nil
}

func (f *FeatureLimiter) getNextReset(interval string) time.Time {
	now := time.Now()
	switch interval {
	case "daily":
		return time.Date(now.Year(), now.Month(), now.Day()+1, 0, 0, 0, 0, now.Location())
	case "weekly":
		daysUntilSunday := 7 - int(now.Weekday())
		return time.Date(now.Year(), now.Month(), now.Day()+daysUntilSunday, 0, 0, 0, 0, now.Location())
	case "monthly":
		return time.Date(now.Year(), now.Month()+1, 1, 0, 0, 0, 0, now.Location())
	case "never":
		return time.Date(9999, 1, 1, 0, 0, 0, 0, now.Location())
	default:
		return time.Date(now.Year(), now.Month(), now.Day()+1, 0, 0, 0, 0, now.Location())
	}
}
