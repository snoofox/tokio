package routes

import (
	"api/models"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func GetRegions(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	var regions []models.Region
	if err := db.Find(&regions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch regions"})
		return
	}
	c.JSON(http.StatusOK, regions)
}
