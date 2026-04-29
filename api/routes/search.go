package routes

import (
	"fmt"
	"net/http"
	"strconv"

	"api/util"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type SearchResult struct {
	ID       string  `json:"ID"`
	Title    string  `json:"Title"`
	Brand    string  `json:"Brand"`
	Price    float64 `json:"PriceRaw"`
	Currency string  `json:"Currency"`
	Category string  `json:"Category"`
	Fabric   string  `json:"Fabric"`
	Image    string  `json:"Image"`
}

type SearchResponse struct {
	ID       string `json:"ID"`
	Title    string `json:"Title"`
	Brand    string `json:"Brand"`
	Price    string `json:"Price"`
	Currency string `json:"Currency"`
	Category string `json:"Category"`
	Fabric   string `json:"Fabric"`
	Image    string `json:"Image"`
}

func Search(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	q := c.DefaultQuery("q", c.PostForm("q"))
	if q == "" {
		c.JSON(http.StatusOK, gin.H{
			"products": []SearchResponse{},
			"page":     1,
			"next":     false,
		})
		return
	}
	category := c.DefaultQuery("category", c.PostForm("category"))
	minPriceStr := c.DefaultQuery("min_price", c.PostForm("min_price"))
	maxPriceStr := c.DefaultQuery("max_price", c.PostForm("max_price"))
	sortOpt := c.DefaultQuery("sort", c.PostForm("sort"))
	gender := util.NormalizeGender(c.DefaultQuery("gender", c.PostForm("gender")))

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	limit := 20
	offset := (page - 1) * limit

	var results []SearchResult

	query := db.Table("products").
		Select("id, title, brand, price, currency, category, fabric, COALESCE(images->>0, '') as image")

	if q != "" {
		search := "%" + q + "%"
		query = query.Where("title ILIKE ? OR brand ILIKE ?", search, search)
	}

	if category != "" && category != "All" {
		query = query.Where("category ILIKE ?", category)
	}

	if gender != "" && gender != "unisex" {
		query = query.Where("gender IN (?, 'unisex')", gender)
	}

	if minPriceStr != "" {
		if p, err := strconv.ParseFloat(minPriceStr, 64); err == nil && p >= 0 {
			query = query.Where("price >= ?", p)
		}
	}
	if maxPriceStr != "" {
		if p, err := strconv.ParseFloat(maxPriceStr, 64); err == nil && p > 0 {
			query = query.Where("price <= ?", p)
		}
	}

	switch sortOpt {
	case "price_asc":
		query = query.Order("price asc")
	case "price_desc":
		query = query.Order("price desc")
	case "newest":
		query = query.Order("created_at desc")
	case "relevance":
		query = query.Order("created_at desc")
	default:
		query = query.Order("created_at desc")
	}

	if err := query.Limit(limit).Offset(offset).Scan(&results).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "search failed"})
		return
	}

	response := make([]SearchResponse, len(results))
	for i, r := range results {
		response[i] = SearchResponse{
			ID:       r.ID,
			Title:    r.Title,
			Brand:    r.Brand,
			Price:    fmt.Sprintf("%.2f", r.Price),
			Currency: r.Currency,
			Category: r.Category,
			Fabric:   r.Fabric,
			Image:    util.ProxyImageURL(r.Image),
		}
	}

	payload := gin.H{
		"products": response,
		"page":     page,
		"next":     len(results) == limit,
	}

	c.JSON(http.StatusOK, payload)
}
