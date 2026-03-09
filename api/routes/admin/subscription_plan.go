package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

type CreateSubscriptionPlanRequest struct {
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

type UpdateSubscriptionPlanRequest struct {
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

func GetSubscriptionPlans(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit := 20
	offset := (page - 1) * limit

	query := db.Model(&models.SubscriptionPlan{})

	if search := c.Query("search"); search != "" {
		query = query.Where("name ILIKE ?", "%"+search+"%")
	}
	if active := c.Query("active"); active != "" {
		query = query.Where("active = ?", active == "true")
	}

	var total int64
	query.Count(&total)

	var plans []models.SubscriptionPlan
	if err := query.Offset(offset).Limit(limit).Order("id desc").Find(&plans).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch subscription plans"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"plans": plans,
		"page":  page,
		"total": total,
		"pages": (total + int64(limit) - 1) / int64(limit),
	})
}

func CreateSubscriptionPlan(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	var req CreateSubscriptionPlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	plan := models.SubscriptionPlan{
		Name:        req.Name,
		Price:       req.Price,
		Currency:    req.Currency,
		Interval:    req.Interval,
		Description: req.Description,
	}

	if req.AppleID != "" {
		plan.AppleID = &req.AppleID
	}
	if req.GoogleID != "" {
		plan.GoogleID = &req.GoogleID
	}

	if plan.Currency == "" {
		plan.Currency = "USD"
	}
	if req.IsDefault != nil {
		plan.IsDefault = *req.IsDefault
	}
	if req.Active != nil {
		plan.Active = *req.Active
	} else {
		plan.Active = true
	}

	tx := db.Begin()
	if req.IsDefault != nil && *req.IsDefault {
		// If setting as default, unset other defaults
		if err := tx.Model(&models.SubscriptionPlan{}).Where("is_default = ?", true).Update("is_default", false).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to unset existing default plan"})
			return
		}
	}

	if err := tx.Create(&plan).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create subscription plan: " + err.Error()})
		return
	}

	tx.Commit()
	c.JSON(http.StatusCreated, gin.H{"plan": plan})
}

func UpdateSubscriptionPlan(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	planID := c.Param("id")
	pid, err := strconv.ParseUint(planID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid subscription plan id"})
		return
	}

	var plan models.SubscriptionPlan
	if err := db.First(&plan, pid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "subscription plan not found"})
		return
	}

	var req UpdateSubscriptionPlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updates := make(map[string]interface{})
	if req.Name != "" {
		updates["name"] = req.Name
	}

	// Handle pointer conversion for IDs to allow setting to NULL or unique value
	if req.AppleID != "" {
		updates["apple_id"] = req.AppleID
	}

	if req.GoogleID != "" {
		updates["google_id"] = req.GoogleID
	}

	if req.Price != nil {
		updates["price"] = *req.Price
	}
	if req.Currency != "" {
		updates["currency"] = req.Currency
	}
	if req.Interval != "" {
		updates["interval"] = req.Interval
	}
	if req.Description != "" {
		updates["description"] = req.Description
	}
	if req.Active != nil {
		updates["active"] = *req.Active
	}

	tx := db.Begin()
	if req.IsDefault != nil {
		updates["is_default"] = *req.IsDefault
		if *req.IsDefault {
			if err := tx.Model(&models.SubscriptionPlan{}).Where("is_default = ? AND id != ?", true, pid).Update("is_default", false).Error; err != nil {
				tx.Rollback()
				c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to unset existing default plan"})
				return
			}
		}
	}

	if len(updates) > 0 {
		if err := tx.Model(&plan).Updates(updates).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update subscription plan: " + err.Error()})
			return
		}
	}

	tx.Commit()

	if err := db.First(&plan, pid).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch updated subscription plan"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"plan": plan})
}

func DeleteSubscriptionPlan(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	planID := c.Param("id")
	pid, err := strconv.ParseUint(planID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid subscription plan id"})
		return
	}

	var plan models.SubscriptionPlan
	if err := db.First(&plan, pid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "subscription plan not found"})
		return
	}

	tx := db.Begin()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to start transaction"})
		return
	}

	// Delete associated limits
	if err := tx.Where("plan_id = ?", pid).Delete(&models.PlanFeatureLimit{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete associated plan limits"})
		return
	}

	// Delete the plan
	if err := tx.Delete(&plan).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete subscription plan"})
		return
	}

	tx.Commit()
	c.JSON(http.StatusOK, gin.H{"message": "subscription plan and associated limits deleted"})
}
