package routes

import (
	"api/models"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type CommentRequest struct {
	ProductID uint   `json:"product_id" binding:"required"`
	Text      string `json:"text" binding:"required"`
	ParentID  *uint  `json:"parent_id"`
}

func AddComment(c *gin.Context) {
	var req CommentRequest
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
	if err := db.First(&p, req.ProductID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	comment := models.Comment{
		UserID:    uint(uid),
		ProductID: req.ProductID,
		Text:      req.Text,
		ParentID:  req.ParentID,
	}

	if err := db.Create(&comment).Error; err != nil {
		slog.Error("Failed to create comment", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to create comment"})
		return
	}

	if err := db.Preload("User").First(&comment, comment.ID).Error; err != nil {
		slog.Error("Failed to load created comment", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to load comment"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "comment added", "comment": comment})
}

func GetComments(c *gin.Context) {
	d, ok := c.Get("db")
	if !ok {
		slog.Error("DB not found in context")
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	db := d.(*gorm.DB)

	productID := c.Param("id")
	pid, err := strconv.ParseUint(productID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid product id"})
		return
	}

	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be a positive integer"})
		return
	}

	limit := 10
	offset := (page - 1) * limit

	var comments []models.Comment
	var total int64

	db.Model(&models.Comment{}).Where("product_id = ? AND parent_id IS NULL", pid).Count(&total)

	if err := db.Where("product_id = ? AND parent_id IS NULL", pid).
		Preload("User").
		Preload("Replies", func(db *gorm.DB) *gorm.DB {
			return db.Preload("User").Order("created_at asc")
		}).
		Order("created_at desc").
		Limit(limit).
		Offset(offset).
		Find(&comments).Error; err != nil {
		slog.Error("Failed to fetch comments", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to fetch comments"})
		return
	}

	hasNext := int64(page*limit) < total

	c.JSON(http.StatusOK, gin.H{
		"comments": comments,
		"page":     page,
		"next":     hasNext,
		"total":    total,
	})
}