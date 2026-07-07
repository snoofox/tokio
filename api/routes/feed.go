package routes

import (
	"api/models"
	"api/utils"
	"log/slog"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type FeedProduct struct {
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

func ProductDetails(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	pid := ctx.Param("id")
	uid, _ := utils.GetUID(ctx)

	var (
		p          models.Product
		act        string
		productErr error
		wg         sync.WaitGroup
	)

	wg.Add(2)
	go func() {
		defer wg.Done()
		productErr = db.Unscoped().Preload("Store").First(&p, "id = ?", pid).Error
	}()
	go func() {
		defer wg.Done()
		var e models.Event
		if err := db.Where("user_id = ? AND product_id = ? AND action IN ?", uid, pid, []string{"like", "dislike", "comment"}).
			Order("created_at DESC").First(&e).Error; err == nil {
			act = e.Action
		}
	}()
	wg.Wait()

	if productErr != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	p.Images = utils.ProxyImagesJSON(p.Images)
	ctx.JSON(http.StatusOK, gin.H{"product": p, "user_action": act})
}

func ProductPriceHistory(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	pid := ctx.Param("id")

	var history []models.PriceHistory
	oneYearAgo := time.Now().AddDate(-1, 0, 0)
	if err := db.Where("product_id = ? AND seen_at >= ?", pid, oneYearAgo).Order("seen_at asc").Find(&history).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch price history"})
		return
	}

	ctx.JSON(http.StatusOK, history)
}

func Feed(ctx *gin.Context) {
	page, err := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "page must be >=1"})
		return
	}
	if page > 500 {
		page = 500 // Prevent deep pagination DoS
	}

	db := ctx.MustGet("db").(*gorm.DB)

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	lim := 20
	off := (page - 1) * 20

	gen := utils.NormalizeGender(ctx.DefaultQuery("gender", ctx.PostForm("gender")))
	if gen == "" {
		gen = user.Gender
	}

	cat := ctx.DefaultQuery("category", ctx.PostForm("category"))

	q := db.Table("products as p").
		Select("p.id, p.title, p.brand, s.name as store_name, s.domain as store_domain, p.currency, p.price, p.category, p.fabric, COALESCE(p.images->>0, '') AS image").
		Joins("LEFT JOIN stores s ON p.store_id = s.id").
		Where("p.deleted_at IS NULL")

	if gen != "All" {
		q = q.Where("p.gender = ?", gen)
	}
	if cat != "" && cat != "All" {
		q = q.Where("p.category = ?", cat)
	}

	minPStr := ctx.DefaultQuery("min_price", ctx.PostForm("min_price"))
	maxPStr := ctx.DefaultQuery("max_price", ctx.PostForm("max_price"))

	if minPStr != "" {
		if p_val, err := strconv.ParseFloat(minPStr, 64); err == nil && p_val >= 0 {
			q = q.Where("p.price >= ?", p_val)
		}
	}
	if maxPStr != "" {
		if p_val, err := strconv.ParseFloat(maxPStr, 64); err == nil && p_val > 0 {
			q = q.Where("p.price <= ?", p_val)
		}
	}

	if ctx.DefaultQuery("sale", "") == "true" {
		q = q.Where("p.price < p.avg_price")
	}

	if len(user.ImgEmbedding.Slice()) > 0 && len(user.TxtEmbedding.Slice()) > 0 {
		q = q.Clauses(clause.OrderBy{
			Expression: clause.Expr{SQL: "(p.img_embedding <=> ?) + (p.txt_embedding <=> ?)", Vars: []any{user.ImgEmbedding, user.TxtEmbedding}},
		})
	} else if len(user.ImgEmbedding.Slice()) > 0 {
		q = q.Clauses(clause.OrderBy{
			Expression: clause.Expr{SQL: "p.img_embedding <=> ?", Vars: []any{user.ImgEmbedding}},
		})
	} else if len(user.TxtEmbedding.Slice()) > 0 {
		q = q.Clauses(clause.OrderBy{
			Expression: clause.Expr{SQL: "p.txt_embedding <=> ?", Vars: []any{user.TxtEmbedding}},
		})
	} else {
		q = q.Clauses(clause.OrderBy{
			Expression: clause.Expr{SQL: "md5(p.id::text || ?::text || CURRENT_DATE::text)", Vars: []any{uid}},
		})
	}

	var products []FeedProduct
	if err := q.Limit(lim).Offset(off).Find(&products).Error; err != nil {
		slog.Error("feed fetch failed", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db query failed"})
		return
	}

	for i := range products {
		products[i].Image = utils.ProxyImageURL(products[i].Image)
	}

	ctx.JSON(http.StatusOK, gin.H{
		"page":     page,
		"products": products,
		"next":     len(products) == lim && page < 500,
	})
}
