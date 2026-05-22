package routes

import (
	"fmt"
	"net/http"
	"strconv"

	"api/utils"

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

func Search(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := ctx.DefaultQuery("q", ctx.PostForm("q"))
	if q == "" {
		ctx.JSON(http.StatusOK, gin.H{
			"products": []SearchResponse{},
			"page":     1,
			"next":     false,
		})
		return
	}
	cat := ctx.DefaultQuery("category", ctx.PostForm("category"))
	minP := ctx.DefaultQuery("min_price", ctx.PostForm("min_price"))
	maxP := ctx.DefaultQuery("max_price", ctx.PostForm("max_price"))
	srt := ctx.DefaultQuery("sort", ctx.PostForm("sort"))
	gen := utils.NormalizeGender(ctx.DefaultQuery("gender", ctx.PostForm("gender")))

	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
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
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "search failed"})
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
			Image:    utils.ProxyImageURL(r.Image),
		}
	}

	ctx.JSON(http.StatusOK, gin.H{
		"products": res,
		"page":     page,
		"next":     len(results) == limit,
	})
}
