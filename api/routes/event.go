package routes

import (
	"api/libs"
	"api/models"
	"api/utils"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func Event(sched *libs.EmbedScheduler) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		db := ctx.MustGet("db").(*gorm.DB)

		var req struct {
			ProductID string `json:"product_id" binding:"required"`
			Action    string `json:"action" binding:"required"`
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

		if err := db.Select("id").First(&models.Product{}, "id = ?", req.ProductID).Error; err != nil {
			ctx.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
			return
		}

		// Handle explicit un-reactions (unlike/undislike)
		if req.Action == "unlike" || req.Action == "undislike" {
			target := "like"
			if req.Action == "undislike" {
				target = "dislike"
			}
			if err := db.Unscoped().
				Where("user_id = ? AND product_id = ? AND action = ?", uid, req.ProductID, target).
				Delete(&models.Event{}).Error; err != nil {
				slog.Error("evt_delete_explicit_err", "err", err)
				ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to record event"})
				return
			}
			if sched != nil {
				sched.Schedule(uint64(uid), target) // trigger rebuild using the base action name
			}
			ctx.JSON(http.StatusOK, gin.H{"message": "recorded"})
			return
		}

		if req.Action == "like" || req.Action == "dislike" {
			var count int64
			db.Model(&models.Event{}).Where("user_id = ? AND product_id = ? AND action = ?", uid, req.ProductID, req.Action).Count(&count)
			if count > 0 {
				ctx.JSON(http.StatusOK, gin.H{"message": "recorded"})
				return
			}

			opposite := "dislike"
			if req.Action == "dislike" {
				opposite = "like"
			}
			if err := db.Unscoped().
				Where("user_id = ? AND product_id = ? AND action = ?", uid, req.ProductID, opposite).
				Delete(&models.Event{}).Error; err != nil {
				slog.Error("evt_delete_reaction_err", "err", err)
				ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to record event"})
				return
			}
		}

		e := models.Event{UserID: uid, ProductID: req.ProductID, Action: req.Action}
		if err := db.Clauses(clause.OnConflict{DoNothing: true}).Create(&e).Error; err != nil {
			slog.Error("evt_create_err", "err", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to record event"})
			return
		}

		if sched != nil {
			sched.Schedule(uint64(uid), req.Action)
		}

		ctx.JSON(http.StatusOK, gin.H{"message": "recorded"})
	}
}
