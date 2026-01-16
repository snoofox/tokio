package routes

import (
	"api/models"
	"log/slog"
	"math/rand"
	"net/http"
	"sort"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

func ProductDetails(c *gin.Context) {
	d, ok := c.Get("db")
	if !ok {
		slog.Error("DB not found in context")
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	db := d.(*gorm.DB)

	productID := c.Param("id")
	pid, err := strconv.ParseUint(productID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid product id"})
		return
	}

	var p models.Product
	if err := db.First(&p, pid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	uidStr, _ := c.Get("uid")
	uid, _ := strconv.ParseUint(uidStr.(string), 10, 32)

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
	v, ok := c.Get("vector")
	if !ok {
		slog.Error("Vector DB not found in context")
		c.JSON(http.StatusInternalServerError, gin.H{"message": "vector db not found"})
		return
	}
	q, ok := v.(*qdrant.Client)
	if !ok {
		slog.Error("Invalid vector db type")
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid vector db type"})
		return
	}
	d, ok := c.Get("db")
	if !ok {
		slog.Error("DB not found in context")
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	db, ok := d.(*gorm.DB)
	if !ok {
		slog.Error("Invalid db type")
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid db type"})
		return
	}

	uidStr, _ := c.Get("uid")
	uidVal, _ := strconv.ParseUint(uidStr.(string), 10, 64)
	uid := uint64(uidVal)

	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be a positive integer"})
		return
	}

	limit := uint64(10)
	offset := uint64((page - 1) * 10)

	var pts []*qdrant.ScoredPoint
	userPt, err := q.Get(c.Request.Context(), &qdrant.GetPoints{
		CollectionName: "users",
		Ids:            []*qdrant.PointId{qdrant.NewIDNum(uid)},
		WithVectors:    qdrant.NewWithVectors(true),
	})

	if err == nil && len(userPt) > 0 {
		vec := userPt[0].Vectors.GetVector()
		if vec != nil {
			denseVec := vec.GetDenseVector()
			if denseVec != nil && len(denseVec.Data) > 0 {
				pts, err = q.Query(c.Request.Context(), &qdrant.QueryPoints{
					CollectionName: "products",
					Query:          qdrant.NewQueryNearest(qdrant.NewVectorInputDense(denseVec.Data)),
					Limit:          &limit,
					Offset:         &offset,
				})
				if err != nil {
					slog.Error("Qdrant query failed", "error", err)
				}
			}
		}
	}

	if len(pts) == 0 {
		// Fallback: Random exploration if no user history
		seed := int64(uid) + int64(time.Now().YearDay())
		r := rand.New(rand.NewSource(seed))

		// UPDATED: Dimension is now 1024 (512 image + 512 text)
		// Based on Marqo/marqo-fashionCLIP concatenation in ingestion script
		const vectorDim = 1024
		randVec := make([]float32, vectorDim)
		for i := range randVec {
			randVec[i] = float32(r.NormFloat64())
		}

		pts, err = q.Query(c.Request.Context(), &qdrant.QueryPoints{
			CollectionName: "products",
			Query:          qdrant.NewQueryNearest(qdrant.NewVectorInputDense(randVec)),
			Limit:          &limit,
			Offset:         &offset,
		})

		if err != nil {
			slog.Error("Qdrant random fallback failed", "error", err)
			limit32 := uint32(10)
			scrollPts, _, err := q.ScrollAndOffset(c.Request.Context(), &qdrant.ScrollPoints{
				CollectionName: "products",
				Limit:          &limit32,
				Offset:         qdrant.NewIDNum(offset),
			})
			if err != nil {
				slog.Error("Qdrant scroll failed", "error", err)
				c.JSON(http.StatusInternalServerError, gin.H{"message": "scroll failed"})
				return
			}
			pts = make([]*qdrant.ScoredPoint, len(scrollPts))
			for i, pt := range scrollPts {
				pts[i] = &qdrant.ScoredPoint{Id: pt.Id}
			}
		}
	}

	ids := make([]uint, 0, len(pts))
	for _, pt := range pts {
		if n := pt.Id.GetNum(); n > 0 {
			ids = append(ids, uint(n))
		}
	}

	type FeedProduct struct {
		ID       uint   `json:"ID"`
		Title    string `json:"Title"`
		Price    string `json:"Price"`
		Category string `json:"Category"`
		Fabric   string `json:"Fabric"`
		Image    string `json:"Image"`
	}

	var products []FeedProduct
	if len(ids) > 0 {
		// Using a specific order to preserve vector search relevance
		if err := db.Raw(`
			SELECT id, title, price, category, fabric,
			        COALESCE(json_extract(images, '$[0]'), '') as image
			FROM products
			WHERE id IN ?
		`, ids).Scan(&products).Error; err != nil {
			slog.Error("Product fetch failed", "error", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "db query failed"})
			return
		}

		idxMap := make(map[uint]int, len(ids))
		for i, id := range ids {
			idxMap[id] = i
		}
		sort.Slice(products, func(i, j int) bool {
			return idxMap[products[i].ID] < idxMap[products[j].ID]
		})
	} else {
		products = []FeedProduct{}
	}

	c.JSON(http.StatusOK, gin.H{
		"page":     page,
		"products": products,
		"next":     len(pts) == int(limit),
	})
}
