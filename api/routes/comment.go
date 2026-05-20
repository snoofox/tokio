package routes

import (
	"api/models"
	"api/util"
	"context"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

func uid(c *gin.Context) (uint, bool) {
	s, ok := c.Get("uid")
	if !ok {
		return 0, false
	}
	n, err := strconv.ParseUint(s.(string), 10, 32)
	if err != nil {
		return 0, false
	}
	return uint(n), true
}

func dbFrom(c *gin.Context) (*gorm.DB, bool) {
	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return nil, false
	}
	return d.(*gorm.DB), true
}

func AddComment(c *gin.Context) {
	var in struct {
		ProductID string `json:"product_id" binding:"required"`
		Text      string `json:"text" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid request"})
		return
	}
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	uid, ok := uid(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}
	comment := models.Comment{
		UserID:    uid,
		ProductID: in.ProductID,
		Text:      in.Text,
	}
	if err := db.Create(&comment).Error; err != nil {
		slog.Error("comment_create_err", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to create comment"})
		return
	}
	if err := db.Preload("User").First(&comment, comment.ID).Error; err != nil {
		slog.Error("comment_load_err", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to load comment"})
		return
	}

	if v, ok := c.Get("vector"); ok {
		if q, ok := v.(*qdrant.Client); ok {
			go util.UpdateUserPref(context.Background(), q, db, uint64(uid), "comment")
		}
	}

	c.JSON(http.StatusOK, gin.H{"message": "comment added", "comment": comment})
}

func GetComments(c *gin.Context) {
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	pid := c.Param("id")
	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be a positive integer"})
		return
	}
	limit := 20
	offset := (page - 1) * limit

	var comments []models.Comment
	var total int64
	db.Model(&models.Comment{}).Where("product_id = ?", pid).Count(&total)

	if err := db.Where("product_id = ?", pid).
		Preload("User").
		Order("created_at desc").Limit(limit).Offset(offset).
		Find(&comments).Error; err != nil {
		slog.Error("fetch comments", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to fetch comments"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"comments": comments,
		"page":     page,
		"next":     int64(page*limit) < total,
		"total":    total,
	})
}

func DeleteComment(c *gin.Context) {
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	uid, ok := uid(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}
	cid := c.Param("id")
	var comment models.Comment
	if err := db.Where("id = ? AND user_id = ?", cid, uid).First(&comment).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "comment not found"})
		return
	}
	if err := db.Delete(&comment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to delete comment"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "comment deleted"})
}
