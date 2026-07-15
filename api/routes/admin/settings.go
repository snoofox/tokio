package admin

import (
	"api/models"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func GetSettings(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var settings []models.Setting
	if err := db.Find(&settings).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"settings": settings})
}

func UpsertSetting(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in struct {
		Key   string `json:"key" binding:"required"`
		Value string `json:"value" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var s models.Setting
	err := db.Where("key = ?", in.Key).First(&s).Error
	if err == gorm.ErrRecordNotFound {
		s = models.Setting{Key: in.Key, Value: in.Value}
		if err := db.Create(&s).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create setting"})
			return
		}
	} else if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	} else {
		if err := db.Model(&s).Update("value", in.Value).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update setting"})
			return
		}
	}

	ctx.JSON(http.StatusOK, gin.H{"setting": s})
}

func DeleteSetting(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	key := ctx.Param("key")
	if err := db.Where("key = ?", key).Delete(&models.Setting{}).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete setting"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "setting deleted"})
}
