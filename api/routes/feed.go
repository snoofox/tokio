package routes

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

func ProductDetails(c *gin.Context) {
	d, ok := c.Get("db")
	if !ok {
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
		c.JSON(http.StatusInternalServerError, gin.H{"message": "vector db not found"})
		return
	}
	q, ok := v.(*qdrant.Client)
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid vector db type"})
		return
	}
	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	db, ok := d.(*gorm.DB)
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid db type"})
		return
	}

	uidStr, _ := c.Get("uid")
	uid, _ := strconv.ParseUint(uidStr.(string), 10, 32)

	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be a positive integer"})
		return
	}

	limit := uint64(10)
	offset := uint64((page - 1) * 10)

	userPt, err := q.Get(c.Request.Context(), &qdrant.GetPoints{
		CollectionName: "users",
		Ids:            []*qdrant.PointId{qdrant.NewIDNum(uid)},
		WithVectors:    qdrant.NewWithVectors(true),
	})

	var pts []*qdrant.ScoredPoint
	if err == nil && len(userPt) > 0 && userPt[0].Vectors != nil {
		vec := userPt[0].Vectors.GetVector().GetDense().Data
		pts, err = q.Query(c.Request.Context(), &qdrant.QueryPoints{
			CollectionName: "products",
			Query:          qdrant.NewQueryNearest(qdrant.NewVectorInputDense(vec)),
			Limit:          &limit,
			Offset:         &offset,
		})
		if err != nil {
			pts = nil
		}
	}

	if len(pts) == 0 {
		limit32 := uint32(10)
		scrollPts, _, err := q.ScrollAndOffset(c.Request.Context(), &qdrant.ScrollPoints{
			CollectionName: "products",
			Limit:          &limit32,
			Offset:         qdrant.NewIDNum(offset),
		})
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "scroll failed", "error": err.Error()})
			return
		}
		pts = make([]*qdrant.ScoredPoint, len(scrollPts))
		for i, pt := range scrollPts {
			pts[i] = &qdrant.ScoredPoint{Id: pt.Id}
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
	if err := db.Raw(`
		SELECT id, title, price, category, fabric,
		       COALESCE(json_extract(images, '$[0]'), '') as image
		FROM products
		WHERE id IN ?
		ORDER BY id
	`, ids).Scan(&products).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db query failed", "error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"page":     page,
		"products": products,
		"next":     len(pts) == int(limit),
	})
}
