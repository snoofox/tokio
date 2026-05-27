package routes

import (
	"api/models"
	"api/utils"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/lib/pq"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

type FeedProduct struct {
	ID       string `json:"ID"`
	Title    string `json:"Title"`
	Brand    string `json:"Brand"`
	Price    string `json:"Price"`
	Currency string `json:"Currency"`
	Category string `json:"Category"`
	Fabric   string `json:"Fabric"`
	Image    string `json:"Image"`
}

func ProductDetails(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	pid := ctx.Param("id")

	uidStr, ok := ctx.Get("uid")
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	uid, err := strconv.ParseUint(uidStr.(string), 10, 64)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid uid"})
		return
	}

	var p models.Product
	if err := db.Preload("Store").First(&p, "id = ?", pid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	var e models.Event
	act := ""
	if err := db.Where("user_id = ? AND product_id = ?", uid, pid).First(&e).Error; err == nil {
		act = e.Action
	}

	var b models.Bookmark
	saved := false
	if err := db.Where("user_id = ? AND product_id = ?", uid, pid).First(&b).Error; err == nil {
		saved = true
	}

	p.Images = utils.ProxyImagesJSON(p.Images)
	p.Gender = utils.DenormalizeGender(p.Gender)

	ctx.JSON(http.StatusOK, gin.H{
		"product":       p,
		"user_action":   act,
		"is_bookmarked": saved,
	})
}

func ProductPriceHistory(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	pid := ctx.Param("id")

	var history []models.PriceHistory
	if err := db.Where("product_id = ?", pid).Order("seen_at asc").Find(&history).Error; err != nil {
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

	v, ok := ctx.Get("vector")
	if !ok {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "vector db not found"})
		return
	}
	q, ok := v.(*qdrant.Client)
	if !ok {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "invalid vector client"})
		return
	}

	db := ctx.MustGet("db").(*gorm.DB)

	uidStr, ok := ctx.Get("uid")
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	uid, err := strconv.ParseUint(uidStr.(string), 10, 64)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid uid"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	lim := uint64(10)
	off := uint64((page - 1) * 10)
	reqCtx := ctx.Request.Context()

	filter := &qdrant.Filter{
		Must: []*qdrant.Condition{
			qdrant.NewMatchKeywords("gender", user.Gender, "unisex"),
		},
		Should: []*qdrant.Condition{
			qdrant.NewMatchKeyword("currency", user.Region),
		},
	}

	var pts []*qdrant.ScoredPoint

	userPt, err := q.Get(reqCtx, &qdrant.GetPoints{
		CollectionName: "users",
		Ids:            []*qdrant.PointId{qdrant.NewIDNum(uid)},
		WithVectors:    qdrant.NewWithVectors(true),
	})

	if err != nil {
		slog.Error("user_vec_get_err", "uid", uid, "err", err)
	} else if len(userPt) == 0 {
		slog.Warn("user_vec_not_found", "uid", uid)
	} else {
		vec := userPt[0].Vectors.GetVector()
		if vec == nil {
			slog.Warn("user_vec_empty", "uid", uid)
		} else {
			dense := vec.GetDenseVector()
			if dense == nil || len(dense.Data) == 0 {
				slog.Warn("dense_vec_miss", "uid", uid)
			} else {
				pts, err = q.Query(reqCtx, &qdrant.QueryPoints{
					CollectionName: "products",
					Query: qdrant.NewQueryNearest(
						qdrant.NewVectorInputDense(dense.Data),
					),
					Using:       qdrant.PtrOf("img"),
					Filter:      filter,
					Limit:       &lim,
					Offset:      &off,
					WithPayload: qdrant.NewWithPayload(true),
				})

				if err != nil {
					slog.Warn("personalized_query_failed", "uid", uid, "err", err)
				}
			}
		}
	}

	if len(pts) == 0 {
		pts, err = q.Query(reqCtx, &qdrant.QueryPoints{
			CollectionName: "products",
			Query:          qdrant.NewQuerySample(qdrant.Sample_Random),
			Filter:         filter,
			Limit:          &lim,
			Offset:         &off,
			WithPayload:    qdrant.NewWithPayload(true),
		})

		if err != nil {
			slog.Error("random_feed_err", "err", err)
			ctx.JSON(http.StatusOK, gin.H{
				"page":     page,
				"products": []FeedProduct{},
				"next":     false,
			})
			return
		}
	}

	ids := make([]string, 0, len(pts))
	for _, pt := range pts {
		if pt.Payload != nil {
			if pid, ok := pt.Payload["pid"]; ok {
				ids = append(ids, pid.GetStringValue())
			}
		}
	}

	var products []FeedProduct
	if len(ids) > 0 {
		query := `
		SELECT p.id, p.title, p.brand, p.currency, p.price, p.category, p.fabric,
		       COALESCE(p.images->>0, '') AS image
		FROM products p
		JOIN unnest(?::text[]) WITH ORDINALITY AS t(id, ord) ON p.id = t.id
		WHERE p.available = true AND p.deleted_at IS NULL
		ORDER BY t.ord
		`

		if err := db.Raw(query, pq.Array(ids)).Scan(&products).Error; err != nil {
			slog.Error("product fetch failed", "err", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db query failed"})
			return
		}
	} else {
		products = []FeedProduct{}
	}

	for i := range products {
		products[i].Image = utils.ProxyImageURL(products[i].Image)
	}

	ctx.JSON(http.StatusOK, gin.H{
		"page":     page,
		"products": products,
		"next":     len(pts) == int(lim),
	})
}
