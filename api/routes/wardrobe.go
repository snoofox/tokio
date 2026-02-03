package routes

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type AddWardrobeItemRequest struct {
	Image    string `json:"image" binding:"required"`
	Title    string `json:"title" binding:"required"`
	Category string `json:"category"`
}

func AddWardrobeItem(c *gin.Context) {
	var req AddWardrobeItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	uidStr := c.GetString("uid")
	uid, err := strconv.ParseUint(uidStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid user id"})
		return
	}
	userID := uint(uid)

	db := c.MustGet("db").(*gorm.DB)

	item := models.WardrobeItem{
		UserID:   userID,
		Image:    req.Image,
		Title:    req.Title,
		Category: req.Category,
	}

	if err := db.Create(&item).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create wardrobe item"})
		return
	}

	c.JSON(http.StatusOK, item)
}

func GetWardrobeItems(c *gin.Context) {
	uidStr := c.GetString("uid")
	uid, err := strconv.ParseUint(uidStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid user id"})
		return
	}
	userID := uint(uid)

	db := c.MustGet("db").(*gorm.DB)

	var items []models.WardrobeItem
	if err := db.Where("user_id = ?", userID).Find(&items).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch wardrobe items"})
		return
	}

	c.JSON(http.StatusOK, items)
}

func DeleteWardrobeItem(c *gin.Context) {
	id := c.Param("id")
	uidStr := c.GetString("uid")
	uid, err := strconv.ParseUint(uidStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid user id"})
		return
	}
	userID := uint(uid)

	db := c.MustGet("db").(*gorm.DB)

	if err := db.Where("id = ? AND user_id = ?", id, userID).Delete(&models.WardrobeItem{}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete wardrobe item"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}
