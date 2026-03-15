package routes

import (
	"api/models"
	"api/util"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type PriceAlertRequest struct {
	ProductID   string  `json:"product_id"`
	TargetPrice float64 `json:"target_price"`
}

func CreatePriceAlert(c *gin.Context) {
	var req PriceAlertRequest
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

	db := util.GetDB(c)
	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "unauthenticated"})
		return
	}

	u64, _ := strconv.ParseUint(uidStr.(string), 10, 32)
	uid := uint(u64)

	var n int64
	db.Model(&models.PriceAlert{}).Where("user_id = ?", uid).Count(&n)

	lim := util.NewFeatureLimiter(db)
	planID, _ := lim.GetUserPlanID(uid)

	var f models.Feature
	if err := db.Where("key = ?", "price_alerts").First(&f).Error; err == nil {
		var l models.PlanFeatureLimit
		if err := db.Where("plan_id = ? AND feature_id = ?", planID, f.ID).First(&l).Error; err == nil {
			if n >= int64(l.Limit) && l.Limit != -1 {
				c.JSON(http.StatusForbidden, gin.H{
					"message": "Limit reached. Upgrade for more alerts.",
					"limit":   l.Limit,
				})
				return
			}
		}
	}

	var p models.Product
	if err := db.First(&p, "id = ?", req.ProductID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	if req.TargetPrice == 0 {
		req.TargetPrice = p.Price * 0.9
	}

	var a models.PriceAlert
	err := db.Where("user_id = ? AND product_id = ?", uid, req.ProductID).First(&a).Error
	if err == nil {
		a.TargetPrice = req.TargetPrice
		a.IsActive = true
		if err := db.Save(&a).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to update"})
			return
		}
	} else if err == gorm.ErrRecordNotFound {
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
	} else {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db error"})
		return
	}

	c.JSON(http.StatusOK, a)
}

func GetPriceAlerts(c *gin.Context) {
	db := util.GetDB(c)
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

	c.JSON(http.StatusOK, as)
}

func DeletePriceAlert(c *gin.Context) {
	id := c.Param("id")
	db := util.GetDB(c)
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

	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

func GetProductAlert(c *gin.Context) {
	pid := c.Param("id")
	db := util.GetDB(c)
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
