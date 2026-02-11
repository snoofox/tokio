package routes

import (
	"api/models"
	"api/util"
	"net/http"

	"github.com/gin-gonic/gin"
)

func GetRegions(c *gin.Context) {
	db := util.GetDB(c)
	var regions []models.Region
	if err := db.Find(&regions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch regions"})
		return
	}
	c.JSON(http.StatusOK, regions)
}
