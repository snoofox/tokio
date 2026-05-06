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

func Event(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	var req struct {
		ProductID string `json:"product_id" binding:"required"`
		Action    string `json:"action" binding:"required"`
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

	var e models.Event
	res := db.Where("user_id = ? AND product_id = ?", uid, req.ProductID).First(&e)

	switch res.Error {
	case gorm.ErrRecordNotFound:
		e = models.Event{
			UserID:    uid,
			ProductID: req.ProductID,
			Action:    req.Action,
		}

		if err := db.Create(&e).Error; err != nil {
			slog.Error("evt_create_err", "err", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to create"})
			return
		}
	case nil:
		if err := db.Model(&e).Update("action", req.Action).Error; err != nil {
			slog.Error("evt_upd_err", "err", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to update"})
			return
		}
	default:
		slog.Error("db_err", "err", res.Error)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "database error"})
		return
	}

	if v, ok := c.Get("vector"); ok {
		if q, ok := v.(*qdrant.Client); ok {
			go util.UpdateUserPref(context.Background(), q, db, uint64(uid), req.Action)
		}
	}

	c.JSON(http.StatusOK, gin.H{"message": "recorded"})
}
