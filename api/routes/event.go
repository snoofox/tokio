package routes

import (
	"api/libs"
	"api/models"
	"api/utils"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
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

		// like and dislike are mutually exclusive: remove any prior reaction before
		// appending the new one so the log stays coherent.
		if req.Action == "like" || req.Action == "dislike" {
			if err := db.Unscoped().Where("user_id = ? AND product_id = ? AND action IN ?",
				uid, req.ProductID, []string{"like", "dislike"}).
				Delete(&models.Event{}).Error; err != nil {
				slog.Error("evt_delete_reaction_err", "err", err)
				ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to record event"})
				return
			}
		}

		e := models.Event{UserID: uid, ProductID: req.ProductID, Action: req.Action}
		if err := db.Create(&e).Error; err != nil {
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
