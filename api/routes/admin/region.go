package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

type CreateRegionRequest struct {
	Code        string `json:"code" binding:"required"`
	Name        string `json:"name" binding:"required"`
	CountryCode string `json:"countryCode" binding:"required"`
}

type UpdateRegionRequest struct {
	Code        string `json:"code"`
	Name        string `json:"name"`
	CountryCode string `json:"countryCode"`
}

func GetRegions(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit := 20
	offset := (page - 1) * limit

	query := db.Model(&models.Region{})

	if search := c.Query("search"); search != "" {
		query = query.Where("name ILIKE ? OR code ILIKE ?", "%"+search+"%", "%"+search+"%")
	}

	var total int64
	query.Count(&total)

	var regions []models.Region
	if err := query.Offset(offset).Limit(limit).Order("id desc").Find(&regions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch regions"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"regions": regions,
		"page":    page,
		"total":   total,
		"pages":   (total + int64(limit) - 1) / int64(limit),
	})
}

func CreateRegion(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	var req CreateRegionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	region := models.Region{
		Code:        req.Code,
		Name:        req.Name,
		CountryCode: req.CountryCode,
	}

	if err := db.Create(&region).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create region"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"region": region})
}

func UpdateRegion(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	regionID := c.Param("id")
	rid, err := strconv.ParseUint(regionID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid region id"})
		return
	}

	var region models.Region
	if err := db.First(&region, rid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "region not found"})
		return
	}

	var req UpdateRegionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updates := make(map[string]interface{})
	if req.Code != "" {
		updates["code"] = req.Code
	}
	if req.Name != "" {
		updates["name"] = req.Name
	}
	if req.CountryCode != "" {
		updates["country_code"] = req.CountryCode
	}

	if len(updates) > 0 {
		if err := db.Model(&region).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update region"})
			return
		}
	}

	if err := db.First(&region, rid).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch updated region"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"region": region})
}

func DeleteRegion(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	regionID := c.Param("id")
	rid, err := strconv.ParseUint(regionID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid region id"})
		return
	}

	var region models.Region
	if err := db.First(&region, rid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "region not found"})
		return
	}

	if err := db.Delete(&region).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete region"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "region deleted"})
}
