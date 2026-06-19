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
	ID          string  `json:"ID"`
	Title       string  `json:"Title"`
	Brand       string  `json:"Brand"`
	StoreName   string  `json:"StoreName"`
	StoreDomain string  `json:"StoreDomain"`
	Price       float64 `json:"PriceRaw"`
	Currency    string  `json:"Currency"`
	Category    string  `json:"Category"`
	Fabric      string  `json:"Fabric"`
	Image       string  `json:"Image"`
}

type SearchResponse struct {
	ID          string `json:"ID"`
	Title       string `json:"Title"`
	Brand       string `json:"Brand"`
	StoreName   string `json:"StoreName"`
	StoreDomain string `json:"StoreDomain"`
	Price       string `json:"Price"`
	Currency    string `json:"Currency"`
	Category    string `json:"Category"`
	Fabric      string `json:"Fabric"`
	Image       string `json:"Image"`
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

	qry := db.Table("products as p").
		Select("p.id, p.title, p.brand, s.name as store_name, s.domain as store_domain, p.price, p.currency, p.category, p.fabric, COALESCE(p.images->>0, '') as image").
		Joins("LEFT JOIN stores s ON p.store_id = s.id").
		Where("p.deleted_at IS NULL")

	if q != "" {
		sq := "%" + q + "%"
		qry = qry.Where("p.title ILIKE ? OR p.brand ILIKE ? OR s.name ILIKE ?", sq, sq, sq)
	}

	if cat != "" && cat != "All" {
		qry = qry.Where("p.category ILIKE ?", cat)
	}

	if gen != "" && gen != "unisex" && gen != "All" {
		qry = qry.Where("p.gender IN (?, 'unisex')", gen)
	}

	if minP != "" {
		if p_val, err := strconv.ParseFloat(minP, 64); err == nil && p_val >= 0 {
			qry = qry.Where("p.price >= ?", p_val)
		}
	}
	if maxP != "" {
		if p_val, err := strconv.ParseFloat(maxP, 64); err == nil && p_val > 0 {
			qry = qry.Where("p.price <= ?", p_val)
		}
	}

	switch srt {
	case "price_asc":
		qry = qry.Order("p.price asc")
	case "price_desc":
		qry = qry.Order("p.price desc")
	case "newest":
		qry = qry.Order("p.created_at desc")
	default:
		qry = qry.Order("p.created_at desc")
	}

	if err := qry.Limit(limit).Offset(off).Scan(&results).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "search failed"})
		return
	}

	res := make([]SearchResponse, len(results))
	for i, r := range results {
		res[i] = SearchResponse{
			ID:          r.ID,
			Title:       r.Title,
			Brand:       r.Brand,
			StoreName:   r.StoreName,
			StoreDomain: r.StoreDomain,
			Price:       fmt.Sprintf("%.2f", r.Price),
			Currency:    r.Currency,
			Category:    r.Category,
			Fabric:      r.Fabric,
			Image:       utils.ProxyImageURL(r.Image),
		}
	}

	ctx.JSON(http.StatusOK, gin.H{
		"products": res,
		"page":     page,
		"next":     len(results) == limit,
	})
}
