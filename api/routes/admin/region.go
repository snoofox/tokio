package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type regionIn struct {
	Code        string `json:"code" binding:"required"`
	Name        string `json:"name" binding:"required"`
	CountryCode string `json:"countryCode" binding:"required"`
}

type regionUpd struct {
	Code        string `json:"code"`
	Name        string `json:"name"`
	CountryCode string `json:"countryCode"`
}

func GetRegions(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.Region{})

	if s := ctx.Query("search"); s != "" {
		q = q.Where("name ILIKE ? OR code ILIKE ?", "%"+s+"%", "%"+s+"%")
	}

	var rs []models.Region
	res, err := paginate(ctx, q, &rs)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"regions": rs, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func CreateRegion(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in regionIn
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	r := models.Region{
		Code:        in.Code,
		Name:        in.Name,
		CountryCode: in.CountryCode,
	}

	if err := db.Create(&r).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create region"})
		return
	}

	ctx.JSON(http.StatusCreated, gin.H{"region": r})
}

func UpdateRegion(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	rid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid region id"})
		return
	}

	var r models.Region
	if err := db.First(&r, rid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "region not found"})
		return
	}

	var in regionUpd
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// map[string]any is used here because values are mixed types as required by GORM's Updates method.
	upd := map[string]any{}
	if in.Code != "" {
		upd["code"] = in.Code
	}
	if in.Name != "" {
		upd["name"] = in.Name
	}
	if in.CountryCode != "" {
		upd["country_code"] = in.CountryCode
	}

	if len(upd) > 0 {
		if err := db.Model(&r).Updates(upd).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update region"})
			return
		}
	}

	db.First(&r, rid)
	ctx.JSON(http.StatusOK, gin.H{"region": r})
}

func DeleteRegion(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	rid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid region id"})
		return
	}

	var r models.Region
	if err := db.First(&r, rid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "region not found"})
		return
	}

	if err := db.Delete(&r).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete region"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "region deleted"})
}
