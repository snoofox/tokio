package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

type ReviewStatusRequest struct {
	Status string `json:"status" binding:"required,oneof=approved rejected"`
}

func GetReviews(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit := 20
	offset := (page - 1) * limit

	query := db.Model(&models.Review{})

	if userID := c.Query("userId"); userID != "" {
		query = query.Where("user_id = ?", userID)
	}
	if productID := c.Query("productId"); productID != "" {
		query = query.Where("product_id = ?", productID)
	}
	if status := c.Query("status"); status != "" {
		query = query.Where("status = ?", status)
	}
	if rating := c.Query("rating"); rating != "" {
		query = query.Where("rating = ?", rating)
	}

	var total int64
	query.Count(&total)

	var reviews []models.Review
	if err := query.Preload("User").Preload("Images").
		Offset(offset).Limit(limit).Order("id desc").Find(&reviews).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch reviews"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"reviews": reviews,
		"page":    page,
		"total":   total,
		"pages":   (total + int64(limit) - 1) / int64(limit),
	})
}

func UpdateReviewStatus(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	reviewID := c.Param("id")
	rid, err := strconv.ParseUint(reviewID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid review id"})
		return
	}

	var req ReviewStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request: status must be 'approved' or 'rejected'"})
		return
	}

	var review models.Review
	if err := db.First(&review, rid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "review not found"})
		return
	}

	review.Status = req.Status
	if err := db.Save(&review).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update review status"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "review status updated", "review": review})
}

func DeleteReview(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	reviewID := c.Param("id")
	rid, err := strconv.ParseUint(reviewID, 10, 32)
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
