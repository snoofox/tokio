package routes

import (
	"api/models"
	"api/util"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func CreatePriceAlert(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	var req struct {
		ProductID   string  `json:"product_id"`
		TargetPrice float64 `json:"target_price"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid request"})
		return
	}

	pid := c.Param("id")
	if pid != "" {
		req.ProductID = pid
	}

	if req.ProductID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "product_id is required"})
		return
	}

	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "unauthenticated"})
		return
	}

	u64, _ := strconv.ParseUint(uidStr.(string), 10, 32)
	uid := uint(u64)

	lim := util.NewFeatureLimiter(db)
	usage, err := lim.CheckAndIncrement(uid, "price_alerts")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check usage limit"})
		return
	}
	if !usage.Allowed {
		c.JSON(http.StatusTooManyRequests, gin.H{
			"error":     "Daily price alert limit reached",
			"remaining": 0,
			"limit":     usage.Limit,
		})
		return
	}

	remaining := usage.Remaining

	var p models.Product
	if err := db.First(&p, "id = ?", req.ProductID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	if req.TargetPrice == 0 {
		req.TargetPrice = p.Price * 0.9
	}

	var a models.PriceAlert
	err = db.Where("user_id = ? AND product_id = ?", uid, req.ProductID).First(&a).Error
	switch err {
	case nil:
		a.TargetPrice = req.TargetPrice
		a.IsActive = true
		if err := db.Save(&a).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to update"})
			return
		}
	case gorm.ErrRecordNotFound:
		a = models.PriceAlert{
			UserID:      uid,
			ProductID:   req.ProductID,
			TargetPrice: req.TargetPrice,
			IsActive:    true,
		}
		if err := db.Create(&a).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to create"})
			return
		}
	default:
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"alert":     a,
		"remaining": remaining,
	})
}

func GetPriceAlerts(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "unauthenticated"})
		return
	}

	u64, _ := strconv.ParseUint(uidStr.(string), 10, 32)
	uid := uint(u64)

	var as []models.PriceAlert
	if err := db.Preload("Product").Where("user_id = ?", uid).Find(&as).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to fetch"})
		return
	}

	lim := util.NewFeatureLimiter(db)
	remaining, _, _ := lim.GetRemainingUsage(uid, "price_alerts")

	c.JSON(http.StatusOK, gin.H{
		"alerts":    as,
		"remaining": remaining,
	})
}

func DeletePriceAlert(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	id := c.Param("id")
	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "unauthenticated"})
		return
	}

	u64, _ := strconv.ParseUint(uidStr.(string), 10, 32)
	uid := uint(u64)

	if err := db.Where("id = ? AND user_id = ?", id, uid).Delete(&models.PriceAlert{}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to delete"})
		return
	}

	lim := util.NewFeatureLimiter(db)
	lim.Rollback(uid, "price_alerts")

	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

func GetProductAlert(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	pid := c.Param("id")
	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "unauthenticated"})
		return
	}

	u64, _ := strconv.ParseUint(uidStr.(string), 10, 32)
	uid := uint(u64)

	var a models.PriceAlert
	if err := db.Where("user_id = ? AND product_id = ?", uid, pid).First(&a).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusOK, gin.H{"alert": nil})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"alert": a})
}
