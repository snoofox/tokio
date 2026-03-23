package routes

import (
	"api/models"
	"api/util"
	"context"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type EventRequest struct {
	ProductID string `json:"product_id" binding:"required"`
	Action    string `json:"action" binding:"required"`
}

func Event(c *gin.Context) {
	var req EventRequest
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

	var e models.Event
	result := db.Where("user_id = ? AND product_id = ?", uid, req.ProductID).First(&e)

	switch result.Error {
	case gorm.ErrRecordNotFound:
		e = models.Event{
			UserID:    uint(uid),
			ProductID: req.ProductID,
			Action:    req.Action,
		}

		if err := db.Create(&e).Error; err != nil {
			slog.Error("Failed to create event", "error", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to create"})
			return
		}
	case nil:
		if err := db.Model(&e).Update("action", req.Action).Error; err != nil {
			slog.Error("Failed to update event", "error", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to update"})
			return
		}
	default:
		slog.Error("Database error during event", "error", result.Error)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "database error"})
		return
	}

	var score int64
	switch req.Action {
	case "like":
		score = 10
	case "view":
		score = 1
	case "review":
		score = 20
	case "dislike":
		score = 5
	default:
		score = 0
	}

	if score > 0 {
		var count int64
		db.Model(&models.Event{}).Where("user_id = ?", uid).Count(&count)

		threshold := int64(50)
		if count <= 5 {
			threshold = 10 // Rapid updates for new users
		}

		should, _ := util.CheckActivity(context.Background(), uint(uid), score, threshold)
		if should {
			go util.QueueEmbedding(context.Background(), uint(uid))
		}
	}

	c.JSON(http.StatusOK, gin.H{"message": "recorded"})
}
