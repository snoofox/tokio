package routes

import (
	"api/models"
	"api/util"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func ToggleBookmark(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	var req struct {
		ProductID string `json:"product_id" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid request"})
		return
	}

	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	u64, err := strconv.ParseUint(uidStr.(string), 10, 32)
	if err != nil {
		slog.Error("uid_parse_err", "err", err)
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid user id"})
		return
	}
	uid := uint(u64)

	var p models.Product
	if err := db.First(&p, "id = ?", req.ProductID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	var b models.Bookmark
	res := db.Where("user_id = ? AND product_id = ?", uid, req.ProductID).First(&b)

	switch res.Error {
	case gorm.ErrRecordNotFound:
		b = models.Bookmark{
			UserID:    uid,
			ProductID: req.ProductID,
		}
		if err := db.Create(&b).Error; err != nil {
			slog.Error("bookmark_create_err", "err", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to bookmark"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "bookmarked", "is_bookmarked": true})
	case nil:
		if err := db.Delete(&b).Error; err != nil {
			slog.Error("bookmark_remove_err", "err", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to remove bookmark"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "bookmark removed", "is_bookmarked": false})
	default:
		slog.Error("db_err", "err", res.Error)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "database error"})
		return
	}
}

func GetBookmarks(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "unauthenticated"})
		return
	}

	u64, _ := strconv.ParseUint(uidStr.(string), 10, 32)
	uid := uint(u64)

	var bs []models.Bookmark
	if err := db.Preload("Product").Where("user_id = ?", uid).Find(&bs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to fetch"})
		return
	}

	ps := make([]models.Product, len(bs))
	for i, b := range bs {
		b.Product.Images = util.ProxyImagesJSON(b.Product.Images)
		ps[i] = b.Product
	}

	c.JSON(http.StatusOK, ps)
}
