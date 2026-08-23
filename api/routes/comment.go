package routes

import (
	"api/libs"
	"api/models"
	"api/utils"
	"encoding/json"
	"log/slog"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

func AddComment(sched *libs.EmbedScheduler) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		db := ctx.MustGet("db").(*gorm.DB)

	var in struct {
		ProductID string `json:"product_id" binding:"required"`
		Text      string `json:"text" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}

	uid, ok := utils.GetUID(ctx)

	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}

	comment := models.Comment{
		UserID:    uid,
		ProductID: in.ProductID,
		Text:      in.Text,
	}
	if err := db.Create(&comment).Error; err != nil {
		slog.Error("comment_create_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create comment"})
		return
	}
	if err := db.Preload("User").First(&comment, comment.ID).Error; err != nil {
		slog.Error("comment_load_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to load comment"})
		return
	}

	if sched != nil {
		sched.Schedule(uint64(uid), "comment")
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "comment added", "comment": comment})
	}
}

func GetComments(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	pid := ctx.Param("id")
	page, err := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "page must be a positive integer"})
		return
	}
	limit := 20
	offset := (page - 1) * limit

	var comments []models.Comment
	var total int64
	db.Model(&models.Comment{}).Where("product_id = ?", pid).Count(&total)

	if err := db.Where("product_id = ?", pid).
		Preload("User", func(db *gorm.DB) *gorm.DB {
			return db.Unscoped()
		}).
		Order("created_at desc").Limit(limit).Offset(offset).
		Find(&comments).Error; err != nil {
		slog.Error("fetch comments", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch comments"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"comments": comments,
		"page":     page,
		"next":     int64(page*limit) < total,
		"total":    total,
	})
}

func ReportComment(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}
	cid := ctx.Param("id")
	var comment models.Comment
	if err := db.Where("id = ?", cid).First(&comment).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "comment not found"})
		return
	}
	var reporters []uint
	raw := comment.ReportedBy
	if raw != nil {
		if err := json.Unmarshal(raw, &reporters); err != nil {
			reporters = []uint{}
		}
	}
	if !slices.Contains(reporters, uid) {
		reporters = append(reporters, uid)
	}
	nowTime := time.Now()
	reportJson, _ := json.Marshal(reporters)
	comment.ReportedBy = datatypes.JSON(reportJson)
	comment.IsReported = true
	comment.ReportedAt = &nowTime
	if err := db.Save(&comment).Error; err != nil {
		slog.Error("comment_report_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to report comment"})
		return
	}
	ctx.JSON(http.StatusOK, gin.H{"message": "comment reported"})
}

func DeleteComment(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}
	cid := ctx.Param("id")
	var comment models.Comment
	if err := db.Where("id = ? AND user_id = ?", cid, uid).First(&comment).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "comment not found"})
		return
	}
	if err := db.Delete(&comment).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete comment"})
		return
	}
	ctx.JSON(http.StatusOK, gin.H{"message": "comment deleted"})
}
