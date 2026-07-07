package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type planLimitIn struct {
	PlanID    uint  `json:"planId" binding:"required"`
	FeatureID uint  `json:"featureId" binding:"required"`
	Limit     int   `json:"limit"`
	IsEnabled *bool `json:"isEnabled"`
}

type planLimitUpd struct {
	PlanID    uint  `json:"planId"`
	FeatureID uint  `json:"featureId"`
	Limit     *int  `json:"limit"`
	IsEnabled *bool `json:"isEnabled"`
}

func GetPlanLimits(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.PlanLimit{})

	if planID := ctx.Query("planId"); planID != "" {
		q = q.Where("plan_id = ?", planID)
	}

	var ls []models.PlanLimit
	res, err := paginate(ctx, q, &ls)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"limits": ls, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func CreatePlanLimit(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in planLimitIn
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	pfl := models.PlanLimit{
		PlanID:    in.PlanID,
		FeatureID: in.FeatureID,
		Limit:     in.Limit,
	}
	if in.IsEnabled != nil {
		pfl.IsEnabled = *in.IsEnabled
	}

	if err := db.Create(&pfl).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create plan feature limit"})
		return
	}

	ctx.JSON(http.StatusCreated, gin.H{"planFeatureLimit": pfl})
}

func UpdatePlanLimit(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	lid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid plan feature limit id"})
		return
	}

	var pfl models.PlanLimit
	if err := db.First(&pfl, lid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "plan feature limit not found"})
		return
	}

	var in planLimitUpd
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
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
	if in.IsEnabled != nil {
		upd["is_enabled"] = *in.IsEnabled
	}

	if len(upd) > 0 {
		if err := db.Model(&pfl).Updates(upd).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update plan feature limit"})
			return
		}
	}

	db.First(&pfl, lid)
	ctx.JSON(http.StatusOK, gin.H{"planFeatureLimit": pfl})
}

func DeletePlanLimit(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	lid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid plan feature limit id"})
		return
	}

	var pfl models.PlanLimit
	if err := db.First(&pfl, lid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "plan feature limit not found"})
		return
	}

	if err := db.Delete(&pfl).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete plan feature limit"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "plan feature limit deleted"})
}
