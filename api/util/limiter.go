package util

import (
	"api/models"
	"time"

	"gorm.io/gorm"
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

func (f *FeatureLimiter) getLimit(featureKey string, userID uint) (*models.Feature, *models.PlanFeatureLimit, error) {
	planID, err := f.GetUserPlanID(userID)
	if err != nil {
		return nil, nil, err
	}

	var feat models.Feature
	if err := f.db.Where("key = ? AND active = ?", featureKey, true).First(&feat).Error; err != nil {
		return nil, nil, err
	}

	var lim models.PlanFeatureLimit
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

	var cur models.UserFeatureUsage
	now := time.Now()
	resetAt := f.getNextReset(feat.ResetInterval)

	if err := f.db.Where("user_id = ? AND feature_id = ?", uid, feat.ID).First(&cur).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			cur = models.UserFeatureUsage{UserID: uid, FeatureID: feat.ID, Count: 0, ResetAt: resetAt}
			f.db.Create(&cur)
		} else {
			return nil, err
		}
	}

	if now.After(cur.ResetAt) {
		cur.Count = 0
		cur.ResetAt = resetAt
	}

	if cur.Count >= lim.Limit {
		return &UsageResult{Allowed: false, Remaining: 0, Limit: lim.Limit}, nil
	}

	cur.Count++
	if err := f.db.Save(&cur).Error; err != nil {
		return nil, err
	}

	return &UsageResult{
		Allowed:   true,
		Remaining: lim.Limit - cur.Count,
		Limit:     lim.Limit,
	}, nil
}

func (f *FeatureLimiter) Check(uid uint, key string) (*UsageResult, error) {
	feat, lim, err := f.getLimit(key, uid)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return &UsageResult{Allowed: false}, nil
		}
		return nil, err
	}

	var cur models.UserFeatureUsage
	if err := f.db.Where("user_id = ? AND feature_id = ?", uid, feat.ID).First(&cur).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return &UsageResult{Allowed: true, Remaining: lim.Limit, Limit: lim.Limit}, nil
		}
		return nil, err
	}

	if time.Now().After(cur.ResetAt) {
		return &UsageResult{Allowed: true, Remaining: lim.Limit, Limit: lim.Limit}, nil
	}

	if cur.Count >= lim.Limit {
		return &UsageResult{Allowed: false, Remaining: 0, Limit: lim.Limit}, nil
	}

	return &UsageResult{
		Allowed:   true,
		Remaining: lim.Limit - cur.Count,
		Limit:     lim.Limit,
	}, nil
}

func (f *FeatureLimiter) Rollback(uid uint, key string) error {
	var feat models.Feature
	if err := f.db.Where("key = ? AND active = ?", key, true).First(&feat).Error; err != nil {
		return err
	}

	var cur models.UserFeatureUsage
	if err := f.db.Where("user_id = ? AND feature_id = ?", uid, feat.ID).First(&cur).Error; err != nil {
		return err
	}

	if cur.Count > 0 {
		cur.Count--
		return f.db.Save(&cur).Error
	}
	return nil
}

func (f *FeatureLimiter) GetUserPlanID(uid uint) (uint, error) {
	var sub models.UserSubscription
	err := f.db.Where("user_id = ? AND status = ?", uid, "active").
		Where("current_period_end > ?", time.Now()).
		First(&sub).Error

	if err == gorm.ErrRecordNotFound {
		var def models.SubscriptionPlan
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

	var cur models.UserFeatureUsage
	if err := f.db.Where("user_id = ? AND feature_id = ?", uid, lim.FeatureID).First(&cur).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return lim.Limit, lim.Limit, nil
		}
		return 0, 0, err
	}

	if time.Now().After(cur.ResetAt) {
		return lim.Limit, lim.Limit, nil
	}

	rem := lim.Limit - cur.Count
	if rem < 0 {
		rem = 0
	}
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
