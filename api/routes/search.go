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
	cat := c.DefaultQuery("category", c.PostForm("category"))
	minP := c.DefaultQuery("min_price", c.PostForm("min_price"))
	maxP := c.DefaultQuery("max_price", c.PostForm("max_price"))
	srt := c.DefaultQuery("sort", c.PostForm("sort"))
	gen := util.NormalizeGender(c.DefaultQuery("gender", c.PostForm("gender")))

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	limit := 20
	off := (page - 1) * limit

	var results []SearchResult

	qry := db.Table("products").
		Select("id, title, brand, price, currency, category, fabric, COALESCE(images->>0, '') as image")

	if q != "" {
		s := "%" + q + "%"
		qry = qry.Where("title ILIKE ? OR brand ILIKE ?", s, s)
	}

	if cat != "" && cat != "All" {
		qry = qry.Where("category ILIKE ?", cat)
	}

	if gen != "" && gen != "unisex" {
		qry = qry.Where("gender IN (?, 'unisex')", gen)
	}

	if minP != "" {
		if p, err := strconv.ParseFloat(minP, 64); err == nil && p >= 0 {
			qry = qry.Where("price >= ?", p)
		}
	}
	if maxP != "" {
		if p, err := strconv.ParseFloat(maxP, 64); err == nil && p > 0 {
			qry = qry.Where("price <= ?", p)
		}
	}

	switch srt {
	case "price_asc":
		qry = qry.Order("price asc")
	case "price_desc":
		qry = qry.Order("price desc")
	case "newest":
		qry = qry.Order("created_at desc")
	case "relevance":
		qry = qry.Order("created_at desc")
	default:
		qry = qry.Order("created_at desc")
	}

	if err := qry.Limit(limit).Offset(off).Scan(&results).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "search failed"})
		return
	}

	res := make([]SearchResponse, len(results))
	for i, r := range results {
		res[i] = SearchResponse{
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

	c.JSON(http.StatusOK, gin.H{
		"products": res,
		"page":     page,
		"next":     len(results) == limit,
	})
}
