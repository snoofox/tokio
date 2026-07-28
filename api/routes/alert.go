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
	if req.TargetPrice < 0 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "target_price cannot be negative"})
		return
	}

	pid := ctx.Param("id")
	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "user_id is invalid"})
		return
	}

	var p models.Product
	if err := db.Where("id = ?", pid).First(&p).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	if req.TargetPrice == 0 {
		req.TargetPrice = p.Price * 0.9
	}

	var a models.PriceAlert
	err := db.Where("user_id = ? AND product_id = ?", uid, pid).First(&a).Error
	switch err {
	case nil:
		if !a.IsActive {
			ledger := libs.NewLedger(db)
			spent, err := ledger.Spend(uid, "price_alert")
			if err != nil {
				ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check credits"})
				return
			}
			if !spent {
				ctx.JSON(http.StatusPaymentRequired, gin.H{
					"title":       "Not Enough Credits",
					"description": "You don't have enough credits to create a price alert.",
				})
				return
			}
		}
		a.TargetPrice = req.TargetPrice
		a.IsActive = true
		if err := db.Save(&a).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update"})
			return
		}
	case gorm.ErrRecordNotFound:
		ledger := libs.NewLedger(db)
		spent, err := ledger.Spend(uid, "price_alert")
		if err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check credits"})
			return
		}
		if !spent {
			ctx.JSON(http.StatusPaymentRequired, gin.H{
				"title":       "Not Enough Credits",
				"description": "You don't have enough credits to create a price alert.",
			})
			return
		}

		a = models.PriceAlert{
			UserID:      uid,
			ProductID:   pid,
			TargetPrice: req.TargetPrice,
			IsActive:    true,
		}
		if err := db.Create(&a).Error; err != nil {
			ledger.Refund(uid, "price_alert")
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create"})
			return
		}
	default:
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"alert": a})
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

	ctx.JSON(http.StatusOK, gin.H{"alerts": as})
}

func DeletePriceAlert(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	pid := ctx.Param("id")

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var a models.PriceAlert
	if err := db.Where("id = ? AND user_id = ?", pid, uid).First(&a).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "alert not found"})
		return
	}

	res := db.Unscoped().Delete(&a)
	if res.Error != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete"})
		return
	}
	if res.RowsAffected == 0 {
		ctx.JSON(http.StatusConflict, gin.H{"error": "alert already deleted"})
		return
	}

	if a.IsActive {
		libs.NewLedger(db).Refund(uid, "price_alert")
	}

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
