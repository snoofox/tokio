package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

func GetComments(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit := 20
	offset := (page - 1) * limit

	var comments []models.Comment
	var total int64

	db.Model(&models.Comment{}).Count(&total)

	if err := db.Offset(offset).Limit(limit).Order("id desc").Find(&comments).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch comments"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"comments": comments,
		"page":     page,
		"total":    total,
		"pages":    (total + int64(limit) - 1) / int64(limit),
	})
}

func DeleteComment(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	commentID := c.Param("id")
	cid, err := strconv.ParseUint(commentID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid comment id"})
		return
	}

	var comment models.Comment
	if err := db.First(&comment, cid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "comment not found"})
		return
	}

	if err := db.Delete(&comment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete comment"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "comment deleted"})
}
