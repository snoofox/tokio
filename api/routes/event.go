package routes

import (
	"api/libs"
	"api/models"
	"context"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

func Event(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var req struct {
		ProductID string `json:"product_id" binding:"required"`
		Action    string `json:"action" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}

	uidStr, ok := ctx.Get("uid")
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}

	u64, err := strconv.ParseUint(uidStr.(string), 10, 32)
	if err != nil {
		slog.Error("uid_parse_err", "err", err)
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}
	uid := uint(u64)

	var p models.Product
	if err := db.First(&p, "id = ?", req.ProductID).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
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
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create"})
			return
		}
	case nil:
		if err := db.Model(&e).Update("action", req.Action).Error; err != nil {
			slog.Error("evt_upd_err", "err", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update"})
			return
		}
	default:
		slog.Error("db_err", "err", res.Error)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "database error"})
		return
	}

	if v, ok := ctx.Get("vector"); ok {
		if q, ok := v.(*qdrant.Client); ok {
			go libs.UpdateUserPref(context.Background(), q, db, uint64(uid), req.Action)
		}
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "recorded"})
}
