package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type reviewStatusIn struct {
	Status string `json:"status" binding:"required,oneof=approved rejected"`
}

func GetReviews(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	q := db.Model(&models.Review{})

	if userID := c.Query("userId"); userID != "" {
		q = q.Where("user_id = ?", userID)
	}
	if productID := c.Query("productId"); productID != "" {
		q = q.Where("product_id = ?", productID)
	}
	if status := c.Query("status"); status != "" {
		q = q.Where("status = ?", status)
	}
	if rating := c.Query("rating"); rating != "" {
		q = q.Where("rating = ?", rating)
	}

	var reviews []models.Review
	q = q.Preload("User").Preload("Images")
	res, err := paginate(c, q, &reviews)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"reviews": reviews, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func UpdateReviewStatus(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	rid, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid review id"})
		return
	}

	var in reviewStatusIn
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request: status must be 'approved' or 'rejected'"})
		return
	}

	var review models.Review
	if err := db.First(&review, rid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "review not found"})
		return
	}

	review.Status = in.Status
	if err := db.Save(&review).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update review status"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "review status updated", "review": review})
}

func DeleteReview(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	rid, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid review id"})
		return
	}

	var review models.Review
	if err := db.First(&review, rid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "review not found"})
		return
	}

	if err := db.Where("review_id = ?", review.ID).Delete(&models.ReviewImage{}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete review images"})
		return
	}

	if err := db.Delete(&review).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete review"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "review deleted"})
}
