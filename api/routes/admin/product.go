package admin

import (
	"api/models"
	"api/util"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

type CreateProductRequest struct {
	URL       string   `json:"url" binding:"required"`
	Title     string   `json:"title" binding:"required"`
	Brand     string   `json:"brand"`
	Price     float64  `json:"price" binding:"required"`
	Currency  string   `json:"currency" binding:"required"`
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
	if err := query.Offset(offset).Limit(limit).Order("id desc").Find(&products).Error; err != nil {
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
		URL:       req.URL,
		Title:     req.Title,
		Brand:     req.Brand,
		Price:     req.Price,
		Currency:  req.Currency,
		Color:     req.Color,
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
	pid, err := strconv.ParseUint(productID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid product id"})
		return
	}

	var product models.Product
	if err := db.First(&product, pid).Error; err != nil {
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

	if err := db.First(&product, pid).Error; err != nil {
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
	pid, err := strconv.ParseUint(productID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid product id"})
		return
	}

	var product models.Product
	if err := db.First(&product, pid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	if err := db.Delete(&product).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete product"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "product deleted"})
}
