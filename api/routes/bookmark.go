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

type BookmarkRequest struct {
	ProductID string `json:"product_id" binding:"required"`
}

func ToggleBookmark(c *gin.Context) {
	var req BookmarkRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid request"})
		return
	}

	d, ok := c.Get("db")
	if !ok {
		slog.Error("DB not found in context")
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	db := d.(*gorm.DB)

	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	uid, err := strconv.ParseUint(uidStr.(string), 10, 32)
	if err != nil {
		slog.Error("Invalid user ID", "error", err)
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid user id"})
		return
	}

	var p models.Product
	if err := db.First(&p, "id = ?", req.ProductID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	var b models.Bookmark
	result := db.Where("user_id = ? AND product_id = ?", uid, req.ProductID).First(&b)

	switch result.Error {
	case gorm.ErrRecordNotFound:
		b = models.Bookmark{
			UserID:    uint(uid),
			ProductID: req.ProductID,
		}
		if err := db.Create(&b).Error; err != nil {
			slog.Error("Failed to create bookmark", "error", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to bookmark"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "bookmarked", "is_bookmarked": true})
	case nil:
		if err := db.Delete(&b).Error; err != nil {
			slog.Error("Failed to remove bookmark", "error", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to remove bookmark"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "bookmark removed", "is_bookmarked": false})
	default:
		slog.Error("Database error during bookmark toggle", "error", result.Error)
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
