package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func GetComments(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.Comment{})
	if userID := ctx.Query("userId"); userID != "" {
		q = q.Where("user_id = ?", userID)
	}
	if productID := ctx.Query("productId"); productID != "" {
		q = q.Where("product_id = ?", productID)
	}

	var comments []models.Comment
	q = q.Preload("User")
	res, err := paginate(ctx, q, &comments)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"comments": comments, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func DeleteComment(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	cid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid comment id"})
		return
	}

	var comment models.Comment
	if err := db.First(&comment, cid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "comment not found"})
		return
	}

	if err := db.Delete(&comment).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete comment"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "comment deleted"})
}
