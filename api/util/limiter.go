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

func (f *FeatureLimiter) CheckAndIncrement(userID uint, featureKey string) (*UsageResult, error) {
	planID, err := f.GetUserPlanID(userID)
	if err != nil {
		return nil, err
	}

	var feature models.Feature
	if err := f.db.Where("key = ? AND active = ?", featureKey, true).First(&feature).Error; err != nil {
		return nil, err
	}

	var limit models.PlanFeatureLimit
	if err := f.db.Where("plan_id = ? AND feature_id = ?", planID, feature.ID).First(&limit).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return &UsageResult{Allowed: false, Remaining: 0, Limit: 0}, nil
		}
		return nil, err
	}

	var usage models.UserFeatureUsage
	now := time.Now()
	resetAt := f.getNextReset(feature.ResetInterval)

	if err := f.db.Where("user_id = ? AND feature_id = ?", userID, feature.ID).First(&usage).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			usage = models.UserFeatureUsage{
				UserID:    userID,
				FeatureID: feature.ID,
				Count:     0,
				ResetAt:   resetAt,
			}
			f.db.Create(&usage)
		} else {
			return nil, err
		}
	}

	if now.After(usage.ResetAt) {
		usage.Count = 0
		usage.ResetAt = resetAt
	}

	if usage.Count >= limit.Limit {
		return &UsageResult{Allowed: false, Remaining: 0, Limit: limit.Limit}, nil
	}

	usage.Count++
	if err := f.db.Save(&usage).Error; err != nil {
		return nil, err
	}

	return &UsageResult{
		Allowed:   true,
		Remaining: limit.Limit - usage.Count,
		Limit:     limit.Limit,
	}, nil
}

func (f *FeatureLimiter) Check(userID uint, featureKey string) (*UsageResult, error) {
	planID, err := f.GetUserPlanID(userID)
	if err != nil {
		return nil, err
	}

	var feature models.Feature
	if err := f.db.Where("key = ? AND active = ?", featureKey, true).First(&feature).Error; err != nil {
		return nil, err
	}

	var limit models.PlanFeatureLimit
	if err := f.db.Where("plan_id = ? AND feature_id = ?", planID, feature.ID).First(&limit).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return &UsageResult{Allowed: false, Remaining: 0, Limit: 0}, nil
		}
		return nil, err
	}

	var usage models.UserFeatureUsage
	now := time.Now()
	if err := f.db.Where("user_id = ? AND feature_id = ?", userID, feature.ID).First(&usage).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return &UsageResult{Allowed: true, Remaining: limit.Limit, Limit: limit.Limit}, nil
		}
		return nil, err
	}

	if now.After(usage.ResetAt) {
		return &UsageResult{Allowed: true, Remaining: limit.Limit, Limit: limit.Limit}, nil
	}

	if usage.Count >= limit.Limit {
		return &UsageResult{Allowed: false, Remaining: 0, Limit: limit.Limit}, nil
	}

	return &UsageResult{
		Allowed:   true,
		Remaining: limit.Limit - usage.Count,
		Limit:     limit.Limit,
	}, nil
}

func (f *FeatureLimiter) Rollback(userID uint, featureKey string) error {
	var feature models.Feature
	if err := f.db.Where("key = ? AND active = ?", featureKey, true).First(&feature).Error; err != nil {
		return err
	}

	var usage models.UserFeatureUsage
	if err := f.db.Where("user_id = ? AND feature_id = ?", userID, feature.ID).First(&usage).Error; err != nil {
		return err
	}

	if usage.Count > 0 {
		usage.Count--
		return f.db.Save(&usage).Error
	}
	return nil
}

func (f *FeatureLimiter) GetUserPlanID(userID uint) (uint, error) {
	var sub models.UserSubscription
	err := f.db.Where("user_id = ? AND status = ?", userID, "active").
		Where("current_period_end > ?", time.Now()).
		First(&sub).Error

	if err == gorm.ErrRecordNotFound {
		var defaultPlan models.SubscriptionPlan
		if err := f.db.Where("is_default = ? AND active = ?", true, true).First(&defaultPlan).Error; err != nil {
			return 0, err
		}
		return defaultPlan.ID, nil
	}
	if err != nil {
		return 0, err
	}
	return sub.PlanID, nil
}

func (f *FeatureLimiter) GetRemainingUsage(userID uint, featureKey string) (int, int, error) {
	planID, err := f.GetUserPlanID(userID)
	if err != nil {
		return 0, 0, err
	}

	var feature models.Feature
	if err := f.db.Where("key = ? AND active = ?", featureKey, true).First(&feature).Error; err != nil {
		return 0, 0, err
	}

	var limit models.PlanFeatureLimit
	if err := f.db.Where("plan_id = ? AND feature_id = ?", planID, feature.ID).First(&limit).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return -1, -1, nil
		}
		return 0, 0, err
	}

	var usage models.UserFeatureUsage
	now := time.Now()
	if err := f.db.Where("user_id = ? AND feature_id = ?", userID, feature.ID).First(&usage).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return limit.Limit, limit.Limit, nil
		}
		return 0, 0, err
	}

	if now.After(usage.ResetAt) {
		return limit.Limit, limit.Limit, nil
	}

	remaining := limit.Limit - usage.Count
	if remaining < 0 {
		remaining = 0
	}
	return remaining, limit.Limit, nil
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
