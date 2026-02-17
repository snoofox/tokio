package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

type CreatePlanFeatureLimitRequest struct {
	PlanID    uint `json:"planId" binding:"required"`
	FeatureID uint `json:"featureId" binding:"required"`
	Limit     int  `json:"limit" binding:"required"`
}

type UpdatePlanFeatureLimitRequest struct {
	PlanID    uint `json:"planId"`
	FeatureID uint `json:"featureId"`
	Limit     *int `json:"limit"`
}

func GetPlanFeatureLimits(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit := 20
	offset := (page - 1) * limit

	query := db.Model(&models.PlanFeatureLimit{})

	if planID := c.Query("planId"); planID != "" {
		query = query.Where("plan_id = ?", planID)
	}

	var total int64
	query.Count(&total)

	var limits []models.PlanFeatureLimit
	if err := query.Offset(offset).Limit(limit).Order("id desc").Find(&limits).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch plan feature limits"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"limits": limits,
		"page":   page,
		"total":  total,
		"pages":  (total + int64(limit) - 1) / int64(limit),
	})
}

func CreatePlanFeatureLimit(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	var req CreatePlanFeatureLimitRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	pfl := models.PlanFeatureLimit{
		PlanID:    req.PlanID,
		FeatureID: req.FeatureID,
		Limit:     req.Limit,
	}

	if err := db.Create(&pfl).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create plan feature limit"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"planFeatureLimit": pfl})
}

func UpdatePlanFeatureLimit(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	limitID := c.Param("id")
	lid, err := strconv.ParseUint(limitID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid plan feature limit id"})
		return
	}

	var pfl models.PlanFeatureLimit
	if err := db.First(&pfl, lid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "plan feature limit not found"})
		return
	}

	var req UpdatePlanFeatureLimitRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updates := make(map[string]interface{})
	if req.PlanID != 0 {
		updates["plan_id"] = req.PlanID
	}
	if req.FeatureID != 0 {
		updates["feature_id"] = req.FeatureID
	}
	if req.Limit != nil {
		updates["limit"] = *req.Limit
	}

	if len(updates) > 0 {
		if err := db.Model(&pfl).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update plan feature limit"})
			return
		}
	}

	if err := db.First(&pfl, lid).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch updated plan feature limit"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"planFeatureLimit": pfl})
}

func DeletePlanFeatureLimit(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	limitID := c.Param("id")
	lid, err := strconv.ParseUint(limitID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid plan feature limit id"})
		return
	}

	var pfl models.PlanFeatureLimit
	if err := db.First(&pfl, lid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "plan feature limit not found"})
		return
	}

	if err := db.Delete(&pfl).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete plan feature limit"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "plan feature limit deleted"})
}
