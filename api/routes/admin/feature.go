package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type featureIn struct {
	Key           string `json:"key" binding:"required"`
	Name          string `json:"name" binding:"required"`
	Description   string `json:"description"`
	ResetInterval string `json:"resetInterval"`
	Active        *bool  `json:"active"`
}

type featureUpd struct {
	Key           string `json:"key"`
	Name          string `json:"name"`
	Description   string `json:"description"`
	ResetInterval string `json:"resetInterval"`
	Active        *bool  `json:"active"`
}

func GetFeatures(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	q := db.Model(&models.Feature{})

	if s := c.Query("search"); s != "" {
		q = q.Where("name ILIKE ? OR key ILIKE ?", "%"+s+"%", "%"+s+"%")
	}
	if a := c.Query("active"); a != "" {
		q = q.Where("active = ?", a == "true")
	}

	var fs []models.Feature
	res, err := paginate(c, q, &fs)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"features": fs, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func CreateFeature(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	var in featureIn
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	f := models.Feature{
		Key:           in.Key,
		Name:          in.Name,
		Description:   in.Description,
		ResetInterval: in.ResetInterval,
	}
	if f.ResetInterval == "" {
		f.ResetInterval = "daily"
	}
	if in.Active != nil {
		f.Active = *in.Active
	} else {
		f.Active = true
	}

	if err := db.Create(&f).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create feature"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"feature": f})
}

func UpdateFeature(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	fid, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid feature id"})
		return
	}

	var f models.Feature
	if err := db.First(&f, fid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "feature not found"})
		return
	}

	var in featureUpd
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// map[string]any is used here because values are mixed types as required by GORM's Updates method.
	upd := map[string]any{}
	if in.Key != "" {
		upd["key"] = in.Key
	}
	if in.Name != "" {
		upd["name"] = in.Name
	}
	if in.Description != "" {
		upd["description"] = in.Description
	}
	if in.ResetInterval != "" {
		upd["reset_interval"] = in.ResetInterval
	}
	if in.Active != nil {
		upd["active"] = *in.Active
	}

	if len(upd) > 0 {
		if err := db.Model(&f).Updates(upd).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update feature"})
			return
		}
	}

	db.First(&f, fid)
	c.JSON(http.StatusOK, gin.H{"feature": f})
}

func DeleteFeature(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	fid, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid feature id"})
		return
	}

	var f models.Feature
	if err := db.First(&f, fid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "feature not found"})
		return
	}

	tx := db.Begin()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to start transaction"})
		return
	}

	if err := tx.Where("feature_id = ?", fid).Delete(&models.PlanFeatureLimit{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete associated plan limits"})
		return
	}

	if err := tx.Delete(&f).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete feature"})
		return
	}

	tx.Commit()
	c.JSON(http.StatusOK, gin.H{"message": "feature and associated limits deleted"})
}
