package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

type CreateFeatureRequest struct {
	Key           string `json:"key" binding:"required"`
	Name          string `json:"name" binding:"required"`
	Description   string `json:"description"`
	ResetInterval string `json:"resetInterval"`
	Active        *bool  `json:"active"`
}

type UpdateFeatureRequest struct {
	Key           string `json:"key"`
	Name          string `json:"name"`
	Description   string `json:"description"`
	ResetInterval string `json:"resetInterval"`
	Active        *bool  `json:"active"`
}

func GetFeatures(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit := 20
	offset := (page - 1) * limit

	query := db.Model(&models.Feature{})

	if search := c.Query("search"); search != "" {
		query = query.Where("name ILIKE ? OR key ILIKE ?", "%"+search+"%", "%"+search+"%")
	}
	if active := c.Query("active"); active != "" {
		query = query.Where("active = ?", active == "true")
	}

	var total int64
	query.Count(&total)

	var features []models.Feature
	if err := query.Offset(offset).Limit(limit).Order("id desc").Find(&features).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch features"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"features": features,
		"page":     page,
		"total":    total,
		"pages":    (total + int64(limit) - 1) / int64(limit),
	})
}

func CreateFeature(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	var req CreateFeatureRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	feature := models.Feature{
		Key:           req.Key,
		Name:          req.Name,
		Description:   req.Description,
		ResetInterval: req.ResetInterval,
	}
	if feature.ResetInterval == "" {
		feature.ResetInterval = "daily"
	}
	if req.Active != nil {
		feature.Active = *req.Active
	} else {
		feature.Active = true
	}

	if err := db.Create(&feature).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create feature"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"feature": feature})
}

func UpdateFeature(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	featureID := c.Param("id")
	fid, err := strconv.ParseUint(featureID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid feature id"})
		return
	}

	var feature models.Feature
	if err := db.First(&feature, fid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "feature not found"})
		return
	}

	var req UpdateFeatureRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updates := make(map[string]interface{})
	if req.Key != "" {
		updates["key"] = req.Key
	}
	if req.Name != "" {
		updates["name"] = req.Name
	}
	if req.Description != "" {
		updates["description"] = req.Description
	}
	if req.ResetInterval != "" {
		updates["reset_interval"] = req.ResetInterval
	}
	if req.Active != nil {
		updates["active"] = *req.Active
	}

	if len(updates) > 0 {
		if err := db.Model(&feature).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update feature"})
			return
		}
	}

	if err := db.First(&feature, fid).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch updated feature"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"feature": feature})
}

func DeleteFeature(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	featureID := c.Param("id")
	fid, err := strconv.ParseUint(featureID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid feature id"})
		return
	}

	var feature models.Feature
	if err := db.First(&feature, fid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "feature not found"})
		return
	}

	tx := db.Begin()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to start transaction"})
		return
	}

	// Delete associated limits
	if err := tx.Where("feature_id = ?", fid).Delete(&models.PlanFeatureLimit{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete associated plan limits"})
		return
	}

	// Delete the feature
	if err := tx.Delete(&feature).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete feature"})
		return
	}

	tx.Commit()
	c.JSON(http.StatusOK, gin.H{"message": "feature and associated limits deleted"})
}
