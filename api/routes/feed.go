package routes

import (
	"api/models"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

type FeedProduct struct {
	ID       uint   `json:"ID"`
	Title    string `json:"Title"`
	Price    string `json:"Price"`
	Currency string `json:"Currency"`
	Category string `json:"Category"`
	Fabric   string `json:"Fabric"`
	Image    string `json:"Image"`
}

func ProductDetails(c *gin.Context) {
	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not in context"})
		return
	}
	db := d.(*gorm.DB)

	productID := c.Param("id")
	pid, err := strconv.ParseUint(productID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid product id"})
		return
	}

	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "unauthorized"})
		return
	}

	uid, err := strconv.ParseUint(uidStr.(string), 10, 64)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "invalid uid"})
		return
	}

	var p models.Product
	if err := db.First(&p, pid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	var e models.Event
	userAction := ""
	if err := db.Where("user_id = ? AND product_id = ?", uid, pid).First(&e).Error; err == nil {
		userAction = e.Action
	}

	var b models.Bookmark
	isBookmarked := false
	if err := db.Where("user_id = ? AND product_id = ?", uid, pid).First(&b).Error; err == nil {
		isBookmarked = true
	}

	c.JSON(http.StatusOK, gin.H{
		"product":       p,
		"user_action":   userAction,
		"is_bookmarked": isBookmarked,
	})
}

func Feed(c *gin.Context) {
	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be >= 1"})
		return
	}

	v, ok := c.Get("vector")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "vector db not found"})
		return
	}
	q, ok := v.(*qdrant.Client)
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "invalid vector client"})
		return
	}

	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not in context"})
		return
	}
	db := d.(*gorm.DB)

	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "unauthorized"})
		return
	}

	uid, err := strconv.ParseUint(uidStr.(string), 10, 64)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "invalid uid"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "user not found"})
		return
	}

	limit := uint64(10)
	offset := uint64((page - 1) * 10)
	ctx := c.Request.Context()

	slog.Info("feed request started", "uid", uid, "page", page)

	slog.Info("user filter values", "uid", user.ID, "region", user.Region, "gender", user.Gender)

	// Hard filters: currency must match region, available must be true
	// Soft filters: gender should match user gender or be unisex
	filter := &qdrant.Filter{
		Must: []*qdrant.Condition{
			qdrant.NewMatchBool("available", true),
			qdrant.NewMatchKeyword("currency", user.Region),
		},
		Should: []*qdrant.Condition{
			qdrant.NewMatchKeywords("gender", user.Gender, "unisex"),
		},
	}

	slog.Info("constructed filter", "filter", filter)

	var pts []*qdrant.ScoredPoint

	userPt, err := q.Get(ctx, &qdrant.GetPoints{
		CollectionName: "users",
		Ids:            []*qdrant.PointId{qdrant.NewIDNum(uid)},
		WithVectors:    qdrant.NewWithVectors(true),
	})

	if err != nil {
		slog.Error("user vector get failed", "uid", uid, "err", err)
	} else if len(userPt) == 0 {
		slog.Warn("user vector not found", "uid", uid)
	} else {
		vec := userPt[0].Vectors.GetVector()
		if vec == nil {
			slog.Warn("user vector empty", "uid", uid)
		} else {
			denseVec := vec.GetDenseVector()
			if denseVec == nil || len(denseVec.Data) == 0 {
				slog.Warn("dense vector missing", "uid", uid)
			} else {
				slog.Info(
					"attempting personalized query",
					"uid", uid,
					"vec_dim", len(denseVec.Data),
				)

				pts, err = q.Query(ctx, &qdrant.QueryPoints{
					CollectionName: "products",
					Query: qdrant.NewQueryNearest(
						qdrant.NewVectorInputDense(denseVec.Data),
					),
					Using:  qdrant.PtrOf("img"), // or "txt"
					Filter: filter,
					Limit:  &limit,
					Offset: &offset,
				})

				if err != nil {
					slog.Warn("personalized query failed", "uid", uid, "err", err)
				} else {
					slog.Info("personalized query success", "uid", uid, "count", len(pts))
				}
			}
		}
	}

	// fallback
	if len(pts) == 0 {
		slog.Info("falling back to random feed", "uid", uid)

		pts, err = q.Query(ctx, &qdrant.QueryPoints{
			CollectionName: "products",
			Query:          qdrant.NewQuerySample(qdrant.Sample_Random),
			Filter:         filter,
			Limit:          &limit,
			Offset:         &offset,
		})

		if err != nil {
			slog.Error("random feed failed", "err", err)
			c.JSON(http.StatusOK, gin.H{
				"page":     page,
				"products": []FeedProduct{},
				"next":     false,
			})
			return
		}
	}

	ids := make([]uint, 0, len(pts))
	for _, pt := range pts {
		if n := pt.Id.GetNum(); n > 0 {
			ids = append(ids, uint(n))
		}
	}

	var products []FeedProduct
	if len(ids) > 0 {
		strIds := make([]string, len(ids))
		for i, id := range ids {
			strIds[i] = strconv.FormatUint(uint64(id), 10)
		}
		idStr := "{" + strings.Join(strIds, ",") + "}"

		query := `
		SELECT p.id, p.title, p.currency, p.price, p.category, p.fabric,
		       COALESCE(p.images->>0, '') AS image
		FROM unnest(?::int[]) WITH ORDINALITY AS t(id, ord)
		JOIN products p ON p.id = t.id
		ORDER BY t.ord
		`

		if err := db.Raw(query, idStr).Scan(&products).Error; err != nil {
			slog.Error("product fetch failed", "err", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "db query failed"})
			return
		}
	} else {
		products = []FeedProduct{}
	}

	c.JSON(http.StatusOK, gin.H{
		"page":     page,
		"products": products,
		"next":     len(pts) == int(limit),
	})
}
