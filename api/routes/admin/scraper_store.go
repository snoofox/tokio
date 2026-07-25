package admin

import (
	"api/models"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type scraperStoreIn struct {
	Domain        string         `json:"domain" binding:"required"`
	Config        datatypes.JSON `json:"config"`
	Status        string         `json:"status"`
	CrawlInterval int            `json:"crawl_interval"`
	ScraperType   string         `json:"scraper_type"`
}

type scraperStoreUpd struct {
	Domain        *string         `json:"domain"`
	Config        *datatypes.JSON `json:"config"`
	Status        *string         `json:"status"`
	CrawlInterval *int            `json:"crawl_interval"`
	ScraperType   *string         `json:"scraper_type"`
}

func GetScraperStores(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.ScraperStore{})

	if s := ctx.Query("search"); s != "" {
		q = q.Where("domain ILIKE ?", "%"+s+"%")
	}

	var stores []models.ScraperStore
	res, err := paginate(ctx, q, &stores)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"scraper_stores": stores, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func GetScraperStore(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	id := ctx.Param("id")

	var store models.ScraperStore
	if err := db.First(&store, id).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "scraper store not found"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"scraper_store": store})
}

func CreateScraperStore(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in scraperStoreIn
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	store := models.ScraperStore{
		Domain:        in.Domain,
		Config:        in.Config,
		Status:        in.Status,
		CrawlInterval: in.CrawlInterval,
		ScraperType:   in.ScraperType,
	}
	if store.Status == "" {
		store.Status = "pending"
	}
	if store.CrawlInterval == 0 {
		store.CrawlInterval = 86400
	}
	if store.ScraperType == "" {
		store.ScraperType = "shopify"
	}

	if err := db.Create(&store).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create scraper store"})
		return
	}

	ctx.JSON(http.StatusCreated, gin.H{"scraper_store": store})
}

func UpdateScraperStore(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	id := ctx.Param("id")

	var store models.ScraperStore
	if err := db.First(&store, id).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "scraper store not found"})
		return
	}

	var in scraperStoreUpd
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	upd := map[string]any{}
	if in.Domain != nil {
		upd["domain"] = *in.Domain
	}
	if in.Config != nil {
		upd["config"] = *in.Config
	}
	if in.Status != nil {
		upd["status"] = *in.Status
	}
	if in.CrawlInterval != nil {
		upd["crawl_interval"] = *in.CrawlInterval
	}
	if in.ScraperType != nil {
		upd["scraper_type"] = *in.ScraperType
	}

	if len(upd) > 0 {
		if err := db.Model(&store).Updates(upd).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update scraper store"})
			return
		}
	}

	db.First(&store, id)
	ctx.JSON(http.StatusOK, gin.H{"scraper_store": store})
}

func DeleteScraperStore(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	id := ctx.Param("id")

	if err := db.Delete(&models.ScraperStore{}, id).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete scraper store"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "scraper store deleted"})
}

func CrawlScraperStoreNow(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	id := ctx.Param("id")

	var store models.ScraperStore
	if err := db.First(&store, id).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "scraper store not found"})
		return
	}

	if err := db.Model(&store).Updates(map[string]any{
		"status":       "pending",
		"last_crawled": nil,
	}).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to trigger crawl"})
		return
	}

	db.First(&store, id)
	ctx.JSON(http.StatusOK, gin.H{"scraper_store": store})
}
