package routes

import (
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"sync"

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

type Facet struct {
	Name string `json:"name"`
}

type FacetsResponse struct {
	Brands  []Facet `json:"brands"`
	Colors  []Facet `json:"colors"`
	Fabrics []Facet `json:"fabrics"`
}

func Search(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := ctx.DefaultQuery("q", ctx.PostForm("q"))
	cat := ctx.DefaultQuery("category", ctx.PostForm("category"))
	minP := ctx.DefaultQuery("min_price", ctx.PostForm("min_price"))
	maxP := ctx.DefaultQuery("max_price", ctx.PostForm("max_price"))
	srt := ctx.DefaultQuery("sort", ctx.PostForm("sort"))
	gen := utils.NormalizeGender(ctx.DefaultQuery("gender", ctx.PostForm("gender")))
	brand := ctx.DefaultQuery("brand", ctx.PostForm("brand"))
	color := ctx.DefaultQuery("color", ctx.PostForm("color"))
	fabric := ctx.DefaultQuery("fabric", ctx.PostForm("fabric"))
	sale := ctx.DefaultQuery("sale", ctx.PostForm("sale"))
	currency := ctx.DefaultQuery("currency", ctx.PostForm("currency"))

	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	if page > 50 {
		page = 50 // Prevent deep pagination DoS
	}
	limit := 20
	off := (page - 1) * limit

	var rows []SearchResult

	bq := db.Table("products as p").Where("p.deleted_at IS NULL").Where("p.status = ?", "Published")

	if q != "" {
		bq = bq.Where("p.fts_document @@ websearch_to_tsquery('english', ?)", q)
	}
	if cat != "" && cat != "All" {
		bq = bq.Where("p.category = ?", cat)
	}
	if gen != "" && gen != "All" {
		bq = bq.Where("p.gender = ?", gen)
	}
	if min, err := strconv.ParseFloat(minP, 64); err == nil && min >= 0 {
		bq = bq.Where("p.price >= ?", min)
	}
	if max, err := strconv.ParseFloat(maxP, 64); err == nil && max > 0 {
		bq = bq.Where("p.price <= ?", max)
	}
	if currency != "" && currency != "All" {
		bq = bq.Where("p.currency = ?", currency)
	}

	facetBq := bq.Session(&gorm.Session{})

	if brand != "" {
		bq = bq.Where("p.brand = ?", brand)
	}
	if color != "" {
		bq = bq.Where("p.color = ?", color)
	}
	if fabric != "" {
		bq = bq.Where("p.fabric = ?", fabric)
	}
	if sale == "true" {
		bq = bq.Where("p.avg_price IS NOT NULL AND p.price < p.avg_price")
		facetBq = facetBq.Where("p.avg_price IS NOT NULL AND p.price < p.avg_price")
	}

	switch srt {
	case "price_asc":
		bq = bq.Order("p.price asc")
	case "price_desc":
		bq = bq.Order("p.price desc")
	case "newest":
		bq = bq.Order("p.created_at desc")
	default:
		bq = bq.Order("p.created_at desc")
	}

	pq := bq.Session(&gorm.Session{}).
		Select("p.id, p.title, p.brand, s.name as store_name, s.domain as store_domain, p.price, p.currency, p.category, p.fabric, COALESCE(p.images->>0, '') as image").
		Joins("LEFT JOIN stores s ON p.store_id = s.id")

	lq := facetBq.Select("p.brand, p.color, p.fabric").Limit(1000)

	var (
		rows    []SearchResult
		aggs    []struct {
			Brand  *string
			Color  *string
			Fabric *string
		}
		rowsErr error
		wg      sync.WaitGroup
	)

	wg.Add(2)
	go func() {
		defer wg.Done()
		rowsErr = pq.Limit(limit).Offset(off).Scan(&rows).Error
	}()
	go func() {
		defer wg.Done()
		if err := db.Table("(?) as p", lq).
			Select("p.brand, p.color, p.fabric").
			Group("GROUPING SETS ((p.brand), (p.color), (p.fabric))").
			Scan(&aggs).Error; err != nil {
			slog.Error("failed to compute search facets", "err", err)
		}
	}()
	wg.Wait()

	if rowsErr != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "search failed"})
		return
	}

	var facets FacetsResponse
	for _, row := range aggs {
		if row.Brand != nil && *row.Brand != "" {
			facets.Brands = append(facets.Brands, Facet{Name: *row.Brand})
		} else if row.Color != nil && *row.Color != "" {
			facets.Colors = append(facets.Colors, Facet{Name: *row.Color})
		} else if row.Fabric != nil && *row.Fabric != "" {
			facets.Fabrics = append(facets.Fabrics, Facet{Name: *row.Fabric})
		}
	}

	out := make([]SearchResponse, len(rows))
	for i, r := range rows {
		out[i] = SearchResponse{
			ID:          r.ID,
			Title:       r.Title,
			Brand:       r.Brand,
			StoreName:   r.StoreName,
			StoreDomain: r.StoreDomain,
			Price:       fmt.Sprintf("%.2f", r.Price),
			Currency:    r.Currency,
			Category:    r.Category,
			Fabric:      r.Fabric,
			Image:       r.Image,
		}
	}

	ctx.JSON(http.StatusOK, gin.H{
		"products": out,
		"facets":   facets,
		"page":     page,
		"next":     len(rows) == limit && page < 50,
	})
}
