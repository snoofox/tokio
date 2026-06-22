package routes

import (
	"api/models"
	"api/utils"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func GetLikes(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	page, err := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "page must be >=1"})
		return
	}
	limit := 20
	offset := (page - 1) * limit

	var events []models.Event
	if err := db.Where("user_id = ? AND action = 'like'", uid).
		Order("created_at DESC").
		Offset(offset).Limit(limit).
		Find(&events).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch likes"})
		return
	}

	var ps []models.Product
	if len(events) > 0 {
		var pids []string
		for _, e := range events {
			pids = append(pids, e.ProductID)
		}

		var unordered []models.Product
		if err := db.Unscoped().Where("id IN ?", pids).Find(&unordered).Error; err == nil {
			pMap := make(map[string]models.Product)
			for _, p := range unordered {
				pMap[p.ID] = p
			}

			for _, pid := range pids {
				if p, exists := pMap[pid]; exists {
					p.Images = utils.ProxyImagesJSON(p.Images)
					ps = append(ps, p)
				}
			}
		}
	} else {
		ps = []models.Product{}
	}

	if ps == nil {
		ps = []models.Product{}
	}

	ctx.JSON(http.StatusOK, gin.H{
		"page":     page,
		"products": ps,
		"next":     len(events) == limit,
	})
}
