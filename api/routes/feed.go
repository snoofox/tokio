package routes

import (
	"api/models"
	"fmt"
	"log/slog"
	"math"
	"math/rand"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

const vectorDim = 512 // CLIP fashionCLIP embedding size
type FeedProduct struct {
	ID       uint   `json:"ID"`
	Title    string `json:"Title"`
	Price    string `json:"Price"`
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
	v, ok := c.Get("vector")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "vector not in context"})
		return
	}
	q := v.(*qdrant.Client)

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

	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be >= 1"})
		return
	}

	limit := uint64(10)
	offset := uint64((page - 1) * 10)

	var pts []*qdrant.ScoredPoint

	// 1. try personalized feed
	userPt, err := q.Get(c.Request.Context(), &qdrant.GetPoints{
		CollectionName: "users",
		Ids:            []*qdrant.PointId{qdrant.NewIDNum(uid)},
		WithVectors: &qdrant.WithVectorsSelector{
			SelectorOptions: &qdrant.WithVectorsSelector_Include{
				Include: &qdrant.VectorsSelector{Names: []string{"img"}},
			},
		},
	})

	if err == nil && len(userPt) > 0 {
		if vec, ok := extractImgVec(userPt[0]); ok {
			pts, err = q.Query(c.Request.Context(), &qdrant.QueryPoints{
				CollectionName: "products",
				Query:          qdrant.NewQueryNearest(qdrant.NewVectorInputDense(vec)),
				Using:          qdrant.PtrOf("img"),
				Limit:          &limit,
				Offset:         &offset,
			})
		}
	}

	// 2. fallback: deterministic random
	if len(pts) == 0 {
		seed := int64(uid) + int64(time.Now().YearDay())
		r := rand.New(rand.NewSource(seed))

		randVec := make([]float32, vectorDim)
		var sumSq float64
		for i := range randVec {
			v := float32(r.NormFloat64())
			randVec[i] = v
			sumSq += float64(v * v)
		}

		norm := float32(1.0 / (math.Sqrt(sumSq) + 1e-8))
		for i := range randVec {
			randVec[i] *= norm
		}

		pts, err = q.Query(c.Request.Context(), &qdrant.QueryPoints{
			CollectionName: "products",
			Query:          qdrant.NewQueryNearest(qdrant.NewVectorInputDense(randVec)),
			Using:          qdrant.PtrOf("img"),
			Limit:          &limit,
			Offset:         &offset,
		})

		if err != nil {
			c.JSON(http.StatusOK, gin.H{
				"page":     page,
				"products": []FeedProduct{},
				"next":     false,
			})
			return
		}
	}

	// extract ids in ranked order
	ids := make([]uint, 0, len(pts))
	for _, pt := range pts {
		if n := pt.Id.GetNum(); n > 0 {
			ids = append(ids, uint(n))
		}
	}

	var products []FeedProduct
	if len(ids) > 0 {
		vals := make([]string, len(ids))
		args := make([]any, 0, len(ids)*2)

		for i, id := range ids {
			vals[i] = "(?, ?)"
			args = append(args, id, i)
		}

		query := fmt.Sprintf(`
			WITH ord(id, pos) AS (
				VALUES %s
			)
			SELECT p.id, p.title, p.price, p.category, p.fabric,
			       COALESCE(json_extract(p.images, '$[0]'), '') AS image
			FROM products p
			JOIN ord ON p.id = ord.id
			ORDER BY ord.pos`, strings.Join(vals, ","))

		if err := db.Raw(query, args...).Scan(&products).Error; err != nil {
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

// extractImgVec pulls image vector from point, returns false if missing
func extractImgVec(pt *qdrant.RetrievedPoint) ([]float32, bool) {
	vectors := pt.Vectors.GetVectors()
	if vectors == nil {
		return nil, false
	}
	imgVec := vectors.Vectors["img"]
	if imgVec == nil {
		return nil, false
	}
	denseVec := imgVec.GetDense()
	if denseVec == nil || len(denseVec.Data) == 0 {
		return nil, false
	}
	return denseVec.Data, true
}
