package admin

import (
	"api/models"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type storeIn struct {
	Domain          string         `json:"domain" binding:"required"`
	Name            string         `json:"name"`
	Logo            string         `json:"logo"`
	Description     string         `json:"description"`
	Reputation      float64        `json:"reputation"`
	Flags           datatypes.JSON `json:"flags"`
	PolicyCheckedAt *time.Time     `json:"policy_checked_at"`
}

type storeUpd struct {
	Name            *string         `json:"name"`
	Logo            *string         `json:"logo"`
	Description     *string         `json:"description"`
	Reputation      *float64        `json:"reputation"`
	Flags           *datatypes.JSON `json:"flags"`
	PolicyCheckedAt *time.Time      `json:"policy_checked_at"`
}

func GetStores(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.Store{})

	if s := ctx.Query("search"); s != "" {
		q = q.Where("domain ILIKE ? OR name ILIKE ?", "%"+s+"%", "%"+s+"%")
	}

	var stores []models.Store
	res, err := paginate(ctx, q, &stores)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"stores": stores, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func GetStore(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	id := ctx.Param("id")

	var store models.Store
	if err := db.First(&store, id).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "store not found"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"store": store})
}

func CreateStore(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in storeIn
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	store := models.Store{
		Domain:          in.Domain,
		Name:            in.Name,
		Logo:            in.Logo,
		Description:     in.Description,
		Reputation:      in.Reputation,
		Flags:           in.Flags,
		PolicyCheckedAt: in.PolicyCheckedAt,
	}

	if err := db.Create(&store).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create store"})
		return
	}

	ctx.JSON(http.StatusCreated, gin.H{"store": store})
}

func UpdateStore(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	id := ctx.Param("id")

	var store models.Store
	if err := db.First(&store, id).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "store not found"})
		return
	}

	var in storeUpd
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	upd := map[string]any{}
	if in.Name != nil {
		upd["name"] = *in.Name
	}
	if in.Logo != nil {
		upd["logo"] = *in.Logo
	}
	if in.Description != nil {
		upd["description"] = *in.Description
	}
	if in.Reputation != nil {
		upd["reputation"] = *in.Reputation
	}
	if in.Flags != nil {
		upd["flags"] = *in.Flags
	}
	if in.PolicyCheckedAt != nil {
		upd["policy_checked_at"] = *in.PolicyCheckedAt
	}

	if len(upd) > 0 {
		if err := db.Model(&store).Updates(upd).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update store"})
			return
		}
	}

	db.First(&store, id)
	ctx.JSON(http.StatusOK, gin.H{"store": store})
}

func DeleteStore(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	id := ctx.Param("id")

	if err := db.Delete(&models.Store{}, id).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete store"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "store deleted"})
}
