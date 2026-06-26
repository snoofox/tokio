package routes

import (
	"api/libs"
	"api/models"
	"api/utils"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func CreatePriceAlert(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var req struct {
		TargetPrice float64 `json:"target_price"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}

	pid := ctx.Param("id")
	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "user_id is invalid"})
		return
	}

	lim := libs.NewFeatureLimiter(db)
	usage, err := lim.CheckAndIncrement(uid, "price_alerts")
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check usage limit"})
		return
	}
	if !usage.Allowed {
		ctx.JSON(http.StatusTooManyRequests, gin.H{
			"error":     "Daily price alert limit reached",
			"remaining": 0,
			"limit":     usage.Limit,
		})
		return
	}

	var p models.Product
	if err := db.First(&p, "id = ?", pid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	if req.TargetPrice == 0 {
		req.TargetPrice = p.Price * 0.9
	}

	var a models.PriceAlert
	err = db.Where("user_id = ? AND product_id = ?", uid, pid).First(&a).Error
	switch err {
	case nil:
		a.TargetPrice = req.TargetPrice
		a.IsActive = true
		if err := db.Save(&a).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update"})
			return
		}
	case gorm.ErrRecordNotFound:
		a = models.PriceAlert{
			UserID:      uid,
			ProductID:   pid,
			TargetPrice: req.TargetPrice,
			IsActive:    true,
		}
		if err := db.Create(&a).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create"})
			return
		}
	default:
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"alert":     a,
		"remaining": usage.Remaining,
	})
}

func GetPriceAlerts(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var as []models.PriceAlert
	if err := db.Preload("Product", func(db *gorm.DB) *gorm.DB {
		return db.Unscoped()
	}).Where("user_id = ?", uid).Find(&as).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch"})
		return
	}

	lim := libs.NewFeatureLimiter(db)
	remaining, _, _ := lim.GetRemainingUsage(uid, "price_alerts")

	ctx.JSON(http.StatusOK, gin.H{
		"alerts":    as,
		"remaining": remaining,
	})
}

func DeletePriceAlert(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	pid := ctx.Param("id")

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	res := db.Unscoped().Where("id = ? AND user_id = ?", pid, uid).Delete(&models.PriceAlert{})
	if res.Error != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete"})
		return
	}
	if res.RowsAffected == 0 {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "alert not found"})
		return
	}

	lim := libs.NewFeatureLimiter(db)
	lim.Rollback(uid, "price_alerts")

	ctx.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

func GetProductAlert(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	pid := ctx.Param("id")

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var a models.PriceAlert
	if err := db.Where("user_id = ? AND product_id = ?", uid, pid).First(&a).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			ctx.JSON(http.StatusOK, gin.H{"alert": nil})
			return
		}
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"alert": a})
}
