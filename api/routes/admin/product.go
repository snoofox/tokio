package admin

import (
	"api/models"
	"api/util"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

type CreateProductRequest struct {
	ID        string   `json:"id" binding:"required"`
	URL       string   `json:"url" binding:"required"`
	Title     string   `json:"title" binding:"required"`
	Brand     string   `json:"brand"`
	Price          float64  `json:"price" binding:"required"`
	CompareAtPrice *float64 `json:"compare_at_price"`
	Currency       string   `json:"currency" binding:"required"`
	Color     string   `json:"color"`
	Fabric    string   `json:"fabric"`
	Fit       string   `json:"fit"`
	Gender    string   `json:"gender"`
	Category  string   `json:"category"`
	Desc      string   `json:"desc"`
	Tags      []string `json:"tags"`
	Images    []string `json:"images"`
	Available bool     `json:"available"`
	PHash     string   `json:"phash"`
	Embed     bool     `json:"embed"`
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
	Tags      []string `json:"tags"`
	Images    []string `json:"images"`
	Available *bool    `json:"available"`
	PHash     string   `json:"phash"`
}

func GetProducts(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit := 20
	offset := (page - 1) * limit

	query := db.Model(&models.Product{})

	if search := c.Query("search"); search != "" {
		query = query.Where("title ILIKE ? OR brand ILIKE ? OR category ILIKE ?", "%"+search+"%", "%"+search+"%", "%"+search+"%")
	}
	if gender := c.Query("gender"); gender != "" {
		query = query.Where("gender = ?", gender)
	}
	if available := c.Query("available"); available != "" {
		query = query.Where("available = ?", available == "true")
	}

	var total int64
	query.Count(&total)

	var products []models.Product
	if err := query.Offset(offset).Limit(limit).Order("created_at desc").Find(&products).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch products"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"products": products,
		"page":     page,
		"total":    total,
		"pages":    (total + int64(limit) - 1) / int64(limit),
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

	product := models.Product{
		ID:             req.ID,
		URL:            req.URL,
		Title:          req.Title,
		Brand:          req.Brand,
		Price:          req.Price,
		CompareAtPrice: req.CompareAtPrice,
		Currency:       req.Currency,
		Color:          req.Color,
		Fabric:    req.Fabric,
		Fit:       req.Fit,
		Gender:    req.Gender,
		Category:  req.Category,
		Desc:      req.Desc,
		Available: req.Available,
		PHash:     req.PHash,
		FetchAt:   time.Now(),
	}

	if req.Tags != nil {
		product.Tags = ConvertToJSONB(req.Tags)
	}
	if req.Images != nil {
		product.Images = ConvertToJSONB(req.Images)
	}

	if err := db.Create(&product).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create product"})
		return
	}

	if req.Embed {
		util.QueueProductEmbedding(c.Request.Context(), product.ID)
	}

	c.JSON(http.StatusCreated, gin.H{"product": product})
}

func UpdateProduct(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	productID := c.Param("id")

	var product models.Product
	if err := db.First(&product, "id = ?", productID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	var req UpdateProductRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updates := make(map[string]interface{})

	if req.URL != "" {
		updates["url"] = req.URL
	}
	if req.Title != "" {
		updates["title"] = req.Title
	}
	if req.Brand != "" {
		updates["brand"] = req.Brand
	}
	if req.Price != nil {
		updates["price"] = *req.Price
	}
	if req.Currency != "" {
		updates["currency"] = req.Currency
	}
	if req.Color != "" {
		updates["color"] = req.Color
	}
	if req.Fabric != "" {
		updates["fabric"] = req.Fabric
	}
	if req.Fit != "" {
		updates["fit"] = req.Fit
	}
	if req.Gender != "" {
		updates["gender"] = req.Gender
	}
	if req.Category != "" {
		updates["category"] = req.Category
	}
	if req.Desc != "" {
		updates["desc"] = req.Desc
	}
	if req.Tags != nil {
		updates["tags"] = ConvertToJSONB(req.Tags)
	}
	if req.Images != nil {
		updates["images"] = ConvertToJSONB(req.Images)
	}
	if req.Available != nil {
		updates["available"] = *req.Available
	}
	if req.PHash != "" {
		updates["phash"] = req.PHash
	}

	if len(updates) > 0 {
		if err := db.Model(&product).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update product"})
			return
		}
	}

	if err := db.First(&product, "id = ?", productID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch updated product"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"product": product})
}

func DeleteProduct(c *gin.Context) {
	db, ok := GetDB(c)
	if !ok {
		return
	}

	productID := c.Param("id")

	var product models.Product
	if err := db.First(&product, "id = ?", productID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	if err := db.Delete(&product).Error; err != nil {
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

	now := time.Now()
	var newProducts int
	var updatedProducts int
	var priceHistoryEntries int

	for _, item := range req {
		var product models.Product
		err := db.First(&product, "id = ?", item.ID).Error

		shouldUpdateHistory := false

		if err != nil {
			// New product
			product = models.Product{
				ID:             item.ID,
				URL:            item.URL,
				Title:          item.Title,
				Brand:          item.Brand,
				Price:          item.Price,
				CompareAtPrice: item.CompareAtPrice,
				Currency:       item.Currency,
				Color:          item.Color,
				Fabric:    item.Fabric,
				Fit:       item.Fit,
				Gender:    item.Gender,
				Category:  item.Category,
				Desc:      item.Desc,
				Available: item.Available,
				PHash:     item.PHash,
				FetchAt:   now,
			}
			if item.Tags != nil {
				product.Tags = ConvertToJSONB(item.Tags)
			}
			if item.Images != nil {
				product.Images = ConvertToJSONB(item.Images)
			}

			if err := db.Create(&product).Error; err != nil {
				slog.Error("failed to create product during sync", "id", item.ID, "error", err)
				continue
			}
			newProducts++
			shouldUpdateHistory = true

			if item.Embed {
				util.QueueProductEmbedding(c.Request.Context(), product.ID)
			}
		} else {
			// Existing product
			if product.Price != item.Price || product.Available != item.Available {
				shouldUpdateHistory = true
			}

			updates := map[string]interface{}{
				"url":              item.URL,
				"title":            item.Title,
				"brand":            item.Brand,
				"price":            item.Price,
				"compare_at_price": item.CompareAtPrice,
				"currency":         item.Currency,
				"color":            item.Color,
				"fabric":           item.Fabric,
				"fit":              item.Fit,
				"gender":           item.Gender,
				"category":         item.Category,
				"desc":             item.Desc,
				"available":        item.Available,
				"phash":            item.PHash,
				"fetch_at":         now,
				"updated_at":       now,
			}
			if item.Tags != nil {
				updates["tags"] = ConvertToJSONB(item.Tags)
			}
			if item.Images != nil {
				updates["images"] = ConvertToJSONB(item.Images)
			}

			if err := db.Model(&product).Updates(updates).Error; err != nil {
				slog.Error("failed to update product during sync", "id", item.ID, "error", err)
				continue
			}
			updatedProducts++

			if item.Embed {
				util.QueueProductEmbedding(c.Request.Context(), product.ID)
			}
		}

		if shouldUpdateHistory {
			history := models.PriceHistory{
				ProductID:      product.ID,
				Price:          item.Price,
				CompareAtPrice: item.CompareAtPrice,
				Available:      item.Available,
				SeenAt:         now,
			}
			if err := db.Create(&history).Error; err != nil {
				slog.Error("failed to create price history during sync", "id", item.ID, "error", err)
			} else {
				priceHistoryEntries++
			}
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"new":           newProducts,
		"updated":       updatedProducts,
		"price_history": priceHistoryEntries,
	})
}
