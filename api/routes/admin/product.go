package admin

import (
	"api/models"
	"api/util"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm/clause"
)

type CreateProductRequest struct {
	ID             string   `json:"id" binding:"required"`
	URL            string   `json:"url" binding:"required"`
	Title          string   `json:"title" binding:"required"`
	Brand          string   `json:"brand"`
	Price          float64  `json:"price" binding:"required"`
	CompareAtPrice *float64 `json:"compare_at_price"`
	Currency       string   `json:"currency" binding:"required"`
	Color          string   `json:"color"`
	Fabric         string   `json:"fabric"`
	Fit            string   `json:"fit"`
	Gender         string   `json:"gender"`
	Category       string   `json:"category"`
	Desc           string   `json:"desc"`
	Caption        string   `json:"caption"`
	Tags           []string `json:"tags"`
	Images         []string `json:"images"`
	Available      bool     `json:"available"`
	Embed          bool     `json:"embed"`
}

type UpdateProductRequest struct {
	URL       string   `json:"url"`
	Title     string   `json:"title"`
	Brand     string   `json:"brand"`
	Price     *float64 `json:"price"`
	Currency  string   `json:"currency"`
	Color     string   `json:"color"`
	Fabric    string   `json:"fabric"`
	Fit       string   `json:"fit"`
	Gender    string   `json:"gender"`
	Category  string   `json:"category"`
	Desc      string   `json:"desc"`
	Caption   string   `json:"caption"`
	Tags      []string `json:"tags"`
	Images    []string `json:"images"`
	Available *bool    `json:"available"`
}

func GetProducts(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	pg, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	l := 20
	off := (pg - 1) * l

	q := db.Model(&models.Product{})

	if s := c.Query("search"); s != "" {
		q = q.Where("title ILIKE ? OR brand ILIKE ? OR category ILIKE ?", "%"+s+"%", "%"+s+"%", "%"+s+"%")
	}
	if g := c.Query("gender"); g != "" {
		q = q.Where("gender = ?", g)
	}
	if cat := c.Query("category"); cat != "" {
		q = q.Where("category = ?", cat)
	}
	if a := c.Query("available"); a != "" {
		q = q.Where("available = ?", a == "true")
	}
	if hc := c.Query("has_caption"); hc == "true" {
		q = q.Where("caption IS NOT NULL AND caption != ''")
	} else if hc == "false" {
		q = q.Where("caption IS NULL OR caption = ''")
	}

	var total int64
	q.Count(&total)

	var ps []models.Product
	if err := q.Offset(off).Limit(l).Order("created_at desc").Find(&ps).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch products"})
		return
	}

	for i := range ps {
		ps[i].Images = util.ProxyImagesJSON(ps[i].Images)
	}

	c.JSON(http.StatusOK, gin.H{
		"products": ps,
		"page":     pg,
		"total":    total,
		"pages":    (total + int64(l) - 1) / int64(l),
	})
}

func CreateProduct(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	var req CreateProductRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	p := models.Product{
		ID:             req.ID,
		URL:            req.URL,
		Title:          req.Title,
		Brand:          req.Brand,
		Price:          req.Price,
		CompareAtPrice: req.CompareAtPrice,
		Currency:       req.Currency,
		Color:          req.Color,
		Fabric:         req.Fabric,
		Fit:            req.Fit,
		Gender:         req.Gender,
		Category:       req.Category,
		Desc:           req.Desc,
		Caption:        req.Caption,
		Available:      req.Available,
		FetchAt:        time.Now(),
	}

	if req.Tags != nil {
		p.Tags = ConvertToJSONB(req.Tags)
	}
	if req.Images != nil {
		p.Images = ConvertToJSONB(req.Images)
	}

	if err := db.Create(&p).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create product"})
		return
	}

	if req.Embed {
		util.QueueProductEmbedding(c.Request.Context(), p.ID)
	}

	p.Images = util.ProxyImagesJSON(p.Images)

	c.JSON(http.StatusCreated, gin.H{"product": p})
}

func UpdateProduct(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	id := c.Param("id")

	var p models.Product
	if err := db.First(&p, "id = ?", id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	var req UpdateProductRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	upd := make(map[string]any)

	if req.URL != "" {
		upd["url"] = req.URL
	}
	if req.Title != "" {
		upd["title"] = req.Title
	}
	if req.Brand != "" {
		upd["brand"] = req.Brand
	}
	if req.Price != nil {
		upd["price"] = *req.Price
	}
	if req.Currency != "" {
		upd["currency"] = req.Currency
	}
	if req.Color != "" {
		upd["color"] = req.Color
	}
	if req.Fabric != "" {
		upd["fabric"] = req.Fabric
	}
	if req.Fit != "" {
		upd["fit"] = req.Fit
	}
	if req.Gender != "" {
		upd["gender"] = req.Gender
	}
	if req.Category != "" {
		upd["category"] = req.Category
	}
	if req.Desc != "" {
		upd["desc"] = req.Desc
	}
	if req.Caption != "" {
		upd["caption"] = req.Caption
	}
	if req.Tags != nil {
		upd["tags"] = ConvertToJSONB(req.Tags)
	}
	if req.Images != nil {
		upd["images"] = ConvertToJSONB(req.Images)
	}
	if req.Available != nil {
		upd["available"] = *req.Available
	}
	if len(upd) > 0 {
		if err := db.Model(&p).Updates(upd).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update product"})
			return
		}
	}

	db.First(&p, "id = ?", id)
	p.Images = util.ProxyImagesJSON(p.Images)
	c.JSON(http.StatusOK, gin.H{"product": p})
}

func DeleteProduct(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	id := c.Param("id")

	if q, ok := GetVector(c); ok {
		qid := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(id)).String()
		ctx := c.Request.Context()
		_, err := q.Delete(ctx, &qdrant.DeletePoints{
			CollectionName: "products",
			Points:         qdrant.NewPointsSelector(qdrant.NewIDUUID(qid)),
			Wait:           qdrant.PtrOf(true),
		})
		if err != nil {
			slog.Error("failed to delete product embedding from qdrant", "err", err, "id", id, "qid", qid)
		} else {
			slog.Info("deleted product embedding from qdrant", "id", id, "qid", qid)
		}
	}

	if err := db.Delete(&models.Product{}, "id = ?", id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete product"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "product deleted"})
}

func SyncProducts(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	var req []CreateProductRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if len(req) == 0 {
		c.JSON(http.StatusOK, gin.H{"processed": 0})
		return
	}

	now := time.Now()
	ps := make([]models.Product, len(req))

	for i, item := range req {
		p := models.Product{
			ID:             item.ID,
			URL:            item.URL,
			Title:          item.Title,
			Brand:          item.Brand,
			Price:          item.Price,
			CompareAtPrice: item.CompareAtPrice,
			Currency:       item.Currency,
			Color:          item.Color,
			Fabric:         item.Fabric,
			Fit:            item.Fit,
			Gender:         item.Gender,
			Category:       item.Category,
			Desc:           item.Desc,
			Available:      item.Available,
			FetchAt:        now,
		}
		if item.Tags != nil {
			p.Tags = ConvertToJSONB(item.Tags)
		}
		if item.Images != nil {
			p.Images = ConvertToJSONB(item.Images)
		}
		ps[i] = p
	}

	err := db.Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "id"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"url", "title", "brand", "price", "compare_at_price", "currency",
			"color", "fabric", "fit", "gender", "category", "desc", "tags",
			"images", "available", "fetch_at", "updated_at",
		}),
	}).Create(&ps).Error

	if err != nil {
		slog.Error("sync batch upsert failed", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "sync failed"})
		return
	}

	for _, item := range req {
		if item.Embed {
			util.QueueProductEmbedding(c.Request.Context(), item.ID)
		}
	}

	c.JSON(http.StatusOK, gin.H{"processed": len(ps)})
}
