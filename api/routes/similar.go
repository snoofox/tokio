package routes

import (
	"fmt"
	"net/http"
	"strconv"

	"api/models"
	"api/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func SimilarProducts(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	pid := ctx.Param("id")

	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	if page > 500 {
		page = 500 // Prevent deep pagination DoS
	}
	lim := 20
	off := (page - 1) * 20

	var p models.Product
	if err := db.Select("img_embedding, txt_embedding, currency").First(&p, "id = ?", pid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "product vector not found"})
		return
	}

	if len(p.ImgEmbedding.Slice()) == 0 && len(p.TxtEmbedding.Slice()) == 0 {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "dense vector missing"})
		return
	}

	q := db.Table("products p").
		Select("p.id, p.title, p.brand, s.name as store_name, s.domain as store_domain, p.price, p.currency, p.category, p.fabric, COALESCE(p.images->>0, '') as image").
		Joins("LEFT JOIN stores s ON p.store_id = s.id").
		Where("p.id != ?", pid).
		Where("p.deleted_at IS NULL").
		Where("p.status = ?", "Published").
		Where("p.currency = ?", p.Currency)

	uid, _ := utils.GetUID(ctx)
	if uid != 0 {
		q = q.Where("NOT EXISTS (SELECT 1 FROM events e WHERE e.user_id = ? AND e.product_id = p.id AND e.action IN ('like','dislike'))", uid)
	}

	if len(p.ImgEmbedding.Slice()) > 0 && len(p.TxtEmbedding.Slice()) > 0 {
		q = q.Clauses(clause.OrderBy{
			Expression: clause.Expr{SQL: "(p.img_embedding <=> ?) + (p.txt_embedding <=> ?)", Vars: []any{p.ImgEmbedding, p.TxtEmbedding}},
		})
	} else if len(p.ImgEmbedding.Slice()) > 0 {
		q = q.Clauses(clause.OrderBy{
			Expression: clause.Expr{SQL: "p.img_embedding <=> ?", Vars: []any{p.ImgEmbedding}},
		})
	} else if len(p.TxtEmbedding.Slice()) > 0 {
		q = q.Clauses(clause.OrderBy{
			Expression: clause.Expr{SQL: "p.txt_embedding <=> ?", Vars: []any{p.TxtEmbedding}},
		})
	}

	cat := ctx.DefaultQuery("category", ctx.PostForm("category"))
	gen := utils.NormalizeGender(ctx.DefaultQuery("gender", ctx.PostForm("gender")))

	if gen != "" && gen != "All" {
		q = q.Where("p.gender = ?", gen)
	}
	if cat != "" && cat != "All" {
		q = q.Where("p.category = ?", cat)
	}

	minS := ctx.DefaultQuery("min_price", ctx.PostForm("min_price"))
	maxS := ctx.DefaultQuery("max_price", ctx.PostForm("max_price"))
	if minS != "" {
		if v, err := strconv.ParseFloat(minS, 64); err == nil && v >= 0 {
			q = q.Where("p.price >= ?", v)
		}
	}
	if maxS != "" {
		if v, err := strconv.ParseFloat(maxS, 64); err == nil && v > 0 {
			q = q.Where("p.price <= ?", v)
		}
	}

	var rows []SearchResult
	if err := q.Limit(lim).Offset(off).Find(&rows).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db query failed"})
		return
	}

	res := make([]SearchResponse, len(rows))
	for i, r := range rows {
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
			Image:       r.Image,
		}
	}

	ctx.JSON(http.StatusOK, gin.H{
		"products": res,
		"page":     page,
		"next":     len(rows) == lim && page < 500,
	})
}
