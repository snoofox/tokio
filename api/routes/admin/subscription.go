package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type planIn struct {
	Name        string  `json:"name" binding:"required"`
	AppleID     string  `json:"appleId"`
	GoogleID    string  `json:"googleId"`
	Price       float64 `json:"price" binding:"required"`
	Currency    string  `json:"currency"`
	Interval    string  `json:"interval" binding:"required"`
	Description string  `json:"description"`
	IsDefault   *bool   `json:"isDefault"`
	Active      *bool   `json:"active"`
}

type planUpd struct {
	Name        string   `json:"name"`
	AppleID     string   `json:"appleId"`
	GoogleID    string   `json:"googleId"`
	Price       *float64 `json:"price"`
	Currency    string   `json:"currency"`
	Interval    string   `json:"interval"`
	Description string   `json:"description"`
	IsDefault   *bool    `json:"isDefault"`
	Active      *bool    `json:"active"`
}

func GetSubscriptionPlans(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.SubscriptionPlan{})

	if s := ctx.Query("search"); s != "" {
		q = q.Where("name ILIKE ?", "%"+s+"%")
	}
	if a := ctx.Query("active"); a != "" {
		q = q.Where("active = ?", a == "true")
	}

	var plans []models.SubscriptionPlan
	res, err := paginate(ctx, q, &plans)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"plans": plans, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func CreateSubscriptionPlan(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in planIn
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	p := models.SubscriptionPlan{
		Name:        in.Name,
		Price:       in.Price,
		Currency:    in.Currency,
		Interval:    in.Interval,
		Description: in.Description,
	}

	if in.AppleID != "" {
		p.AppleID = &in.AppleID
	}
	if in.GoogleID != "" {
		p.GoogleID = &in.GoogleID
	}

	if p.Currency == "" {
		p.Currency = "USD"
	}
	if in.IsDefault != nil {
		p.IsDefault = *in.IsDefault
	} else {
		p.IsDefault = true
	}
	if in.Active != nil {
		p.Active = *in.Active
	} else {
		p.Active = true
	}

	tx := db.Begin()
	if in.IsDefault != nil && *in.IsDefault {
		if err := tx.Model(&models.SubscriptionPlan{}).Where("is_default = ?", true).Update("is_default", false).Error; err != nil {
			tx.Rollback()
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to unset existing default plan"})
			return
		}
	}

	if err := tx.Create(&p).Error; err != nil {
		tx.Rollback()
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create subscription plan: " + err.Error()})
		return
	}

	tx.Commit()
	ctx.JSON(http.StatusCreated, gin.H{"plan": p})
}

func UpdateSubscriptionPlan(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	pid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid subscription plan id"})
		return
	}

	var p models.SubscriptionPlan
	if err := db.First(&p, pid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "subscription plan not found"})
		return
	}

	var in planUpd
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// map[string]any is used here because values are mixed types as required by GORM's Updates method.
	upd := map[string]any{}
	if in.Name != "" {
		upd["name"] = in.Name
	}
	if in.AppleID != "" {
		upd["apple_id"] = in.AppleID
	}
	if in.GoogleID != "" {
		upd["google_id"] = in.GoogleID
	}
	if in.Price != nil {
		upd["price"] = *in.Price
	}
	if in.Currency != "" {
		upd["currency"] = in.Currency
	}
	if in.Interval != "" {
		upd["interval"] = in.Interval
	}
	if in.Description != "" {
		upd["description"] = in.Description
	}
	if in.Active != nil {
		upd["active"] = *in.Active
	}

	tx := db.Begin()
	if in.IsDefault != nil {
		upd["is_default"] = *in.IsDefault
		if *in.IsDefault {
			if err := tx.Model(&models.SubscriptionPlan{}).Where("is_default = ? AND id != ?", true, pid).Update("is_default", false).Error; err != nil {
				tx.Rollback()
				ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to unset existing default plan"})
				return
			}
		}
	}

	if len(upd) > 0 {
		if err := tx.Model(&p).Updates(upd).Error; err != nil {
			tx.Rollback()
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update subscription plan: " + err.Error()})
			return
		}
	}

	tx.Commit()

	db.First(&p, pid)
	ctx.JSON(http.StatusOK, gin.H{"plan": p})
}

func DeleteSubscriptionPlan(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	pid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid subscription plan id"})
		return
	}

	var p models.SubscriptionPlan
	if err := db.First(&p, pid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "subscription plan not found"})
		return
	}

	tx := db.Begin()
	if tx.Error != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to start transaction"})
		return
	}

	if err := tx.Where("plan_id = ?", pid).Delete(&models.PlanFeatureLimit{}).Error; err != nil {
		tx.Rollback()
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete associated plan limits"})
		return
	}

	if err := tx.Delete(&p).Error; err != nil {
		tx.Rollback()
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete subscription plan"})
		return
	}

	tx.Commit()
	ctx.JSON(http.StatusOK, gin.H{"message": "subscription plan and associated limits deleted"})
}
