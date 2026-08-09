package routes

import (
	"api/libs"
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func AddWardrobeItem(ctx *gin.Context) {
	var req struct {
		Image    string `json:"image" binding:"required"`
		Title    string `json:"title" binding:"required"`
		Category string `json:"category"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}

	uidStr := ctx.GetString("uid")
	u64, err := strconv.ParseUint(uidStr, 10, 64)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid user id"})
		return
	}
	uid := uint(u64)

	db := ctx.MustGet("db").(*gorm.DB)

	ledger := libs.NewLedger(db)
	spent, err := ledger.Spend(uid, "wardrobe_item")
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check credits"})
		return
	}
	if !spent {
		ctx.JSON(http.StatusPaymentRequired, gin.H{
			"title":       "Not Enough Credits",
			"description": "You don't have enough credits to add a wardrobe item.",
		})
		return
	}

	item := models.WardrobeItem{
		UserID:   uid,
		Image:    req.Image,
		Title:    req.Title,
		Category: req.Category,
	}

	if err := db.Create(&item).Error; err != nil {
		ledger.Refund(uid, "wardrobe_item")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create wardrobe item"})
		return
	}

	go libs.GenItemCaption(db, uid, item.ID, item.Image, item.Category)

	ctx.JSON(http.StatusOK, item)
}

func GetWardrobeItems(ctx *gin.Context) {
	uidStr := ctx.GetString("uid")
	u64, err := strconv.ParseUint(uidStr, 10, 64)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid user id"})
		return
	}
	uid := uint(u64)

	db := ctx.MustGet("db").(*gorm.DB)

	var items []models.WardrobeItem
	if err := db.Where("user_id = ?", uid).Find(&items).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch wardrobe items"})
		return
	}

	ctx.JSON(http.StatusOK, items)
}

func DeleteWardrobeItem(ctx *gin.Context) {
	idStr := ctx.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid item id"})
		return
	}
	uidStr := ctx.GetString("uid")
	u64, err := strconv.ParseUint(uidStr, 10, 64)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid user id"})
		return
	}
	uid := uint(u64)

	db := ctx.MustGet("db").(*gorm.DB)

	res := db.Where("id = ? AND user_id = ?", id, uid).Delete(&models.WardrobeItem{})
	if res.Error != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete wardrobe item"})
		return
	}
	if res.RowsAffected == 0 {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "wardrobe item not found"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "deleted"})
}
