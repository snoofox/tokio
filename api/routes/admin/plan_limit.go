package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type planLimitIn struct {
	PlanID    uint `json:"planId" binding:"required"`
	FeatureID uint `json:"featureId" binding:"required"`
	Limit     int  `json:"limit" binding:"required"`
}

type planLimitUpd struct {
	PlanID    uint `json:"planId"`
	FeatureID uint `json:"featureId"`
	Limit     *int `json:"limit"`
}

func GetPlanFeatureLimits(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	q := db.Model(&models.PlanFeatureLimit{})

	if planID := c.Query("planId"); planID != "" {
		q = q.Where("plan_id = ?", planID)
	}

	var ls []models.PlanFeatureLimit
	res, err := paginate(c, q, &ls)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"limits": ls, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func CreatePlanFeatureLimit(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	var in planLimitIn
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	pfl := models.PlanFeatureLimit{
		PlanID:    in.PlanID,
		FeatureID: in.FeatureID,
		Limit:     in.Limit,
	}

	if err := db.Create(&pfl).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create plan feature limit"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"planFeatureLimit": pfl})
}

func UpdatePlanFeatureLimit(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	lid, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid plan feature limit id"})
		return
	}

	var pfl models.PlanFeatureLimit
	if err := db.First(&pfl, lid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "plan feature limit not found"})
		return
	}

	var in planLimitUpd
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// map[string]any is used here because values are mixed types as required by GORM's Updates method.
	upd := map[string]any{}
	if in.PlanID != 0 {
		upd["plan_id"] = in.PlanID
	}
	if in.FeatureID != 0 {
		upd["feature_id"] = in.FeatureID
	}
	if in.Limit != nil {
		upd["limit"] = *in.Limit
	}

	if len(upd) > 0 {
		if err := db.Model(&pfl).Updates(upd).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update plan feature limit"})
			return
		}
	}

	db.First(&pfl, lid)
	c.JSON(http.StatusOK, gin.H{"planFeatureLimit": pfl})
}

func DeletePlanFeatureLimit(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	lid, err := strconv.ParseUint(c.Param("id"), 10, 32)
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
