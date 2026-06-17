package routes

import (
	"api/models"
	"api/utils"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func ToggleBookmark(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var req struct {
		ProductID string `json:"product_id" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var p models.Product
	if err := db.First(&p, "id = ?", req.ProductID).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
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
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to bookmark"})
			return
		}
		ctx.JSON(http.StatusOK, gin.H{"message": "bookmarked", "is_bookmarked": true})
	case nil:
		if err := db.Delete(&b).Error; err != nil {
			slog.Error("bookmark_remove_err", "err", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to remove bookmark"})
			return
		}
		ctx.JSON(http.StatusOK, gin.H{"message": "bookmark removed", "is_bookmarked": false})
	default:
		slog.Error("db_err", "err", res.Error)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "database error"})
		return
	}
}

func GetBookmarks(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	page, err := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "page must be >=1"})
		return
	}
	limit := 20
	offset := (page - 1) * limit

	var bs []models.Bookmark
	if err := db.Preload("Product", func(db *gorm.DB) *gorm.DB {
		return db.Unscoped()
	}).Where("user_id = ?", uid).Offset(offset).Limit(limit).Find(&bs).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch"})
		return
	}

	ps := make([]models.Product, len(bs))
	for i, b := range bs {
		b.Product.Images = utils.ProxyImagesJSON(b.Product.Images)
		ps[i] = b.Product
	}

	ctx.JSON(http.StatusOK, gin.H{
		"page":     page,
		"products": ps,
		"next":     len(bs) == limit,
	})
}
