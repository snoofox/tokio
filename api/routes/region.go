package routes

import (
	"api/models"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func GetRegions(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var regions []models.Region
	if err := db.Find(&regions).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch regions"})
		return
	}
	ctx.JSON(http.StatusOK, regions)
}
