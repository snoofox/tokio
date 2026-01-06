package routes

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

type EventRequest struct {
	ProductID uint   `json:"product_id" binding:"required"`
	Action    string `json:"action" binding:"required"`
}

func Event(c *gin.Context) {
	var req EventRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid request"})
		return
	}

	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	db := d.(*gorm.DB)

	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	uid, err := strconv.ParseUint(uidStr.(string), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid user id"})
		return
	}

	var p models.Product
	if err := db.First(&p, req.ProductID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	var e models.Event
	result := db.Where("user_id = ? AND product_id = ?", uid, req.ProductID).First(&e)

	switch result.Error {
	case gorm.ErrRecordNotFound:
		e = models.Event{
			UserID:    uint(uid),
			ProductID: req.ProductID,
			Action:    req.Action,
		}
		if err := db.Create(&e).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to create"})
			return
		}
	case nil:
		if err := db.Model(&e).Update("action", req.Action).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to update"})
			return
		}
	default:
		c.JSON(http.StatusInternalServerError, gin.H{"message": "database error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "recorded"})
}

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
	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be a positive integer"})
		return
	}
	limit := uint32(10)
	offset := uint64((page - 1) * 10)
	pts, nextOffset, err := q.ScrollAndOffset(c.Request.Context(), &qdrant.ScrollPoints{
		CollectionName: "products",
		Limit:          &limit,
		Offset:         qdrant.NewIDNum(offset),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "scroll failed", "error": err.Error()})
		return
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
		"next":     nextOffset != nil,
	})
}

type BookmarkRequest struct {
	ProductID uint `json:"product_id" binding:"required"`
}

func ToggleBookmark(c *gin.Context) {
	var req BookmarkRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid request"})
		return
	}

	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	db := d.(*gorm.DB)

	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	uid, err := strconv.ParseUint(uidStr.(string), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid user id"})
		return
	}

	var p models.Product
	if err := db.First(&p, req.ProductID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	var b models.Bookmark
	result := db.Where("user_id = ? AND product_id = ?", uid, req.ProductID).First(&b)

	switch result.Error {
	case gorm.ErrRecordNotFound:
		b = models.Bookmark{
			UserID:    uint(uid),
			ProductID: req.ProductID,
		}
		if err := db.Create(&b).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to bookmark"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "bookmarked", "is_bookmarked": true})
	case nil:
		if err := db.Delete(&b).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to remove bookmark"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "bookmark removed", "is_bookmarked": false})
	default:
		c.JSON(http.StatusInternalServerError, gin.H{"message": "database error"})
		return
	}
}

type CommentRequest struct {
	ProductID uint   `json:"product_id" binding:"required"`
	Text      string `json:"text" binding:"required"`
	ParentID  *uint  `json:"parent_id"`
}

func AddComment(c *gin.Context) {
	var req CommentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid request"})
		return
	}

	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	db := d.(*gorm.DB)

	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	uid, err := strconv.ParseUint(uidStr.(string), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid user id"})
		return
	}

	var p models.Product
	if err := db.First(&p, req.ProductID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	comment := models.Comment{
		UserID:    uint(uid),
		ProductID: req.ProductID,
		Text:      req.Text,
		ParentID:  req.ParentID,
	}

	if err := db.Create(&comment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to create comment"})
		return
	}

	if err := db.Preload("User").First(&comment, comment.ID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to load comment"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "comment added", "comment": comment})
}

func GetComments(c *gin.Context) {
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

	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be a positive integer"})
		return
	}

	limit := 10
	offset := (page - 1) * limit

	var comments []models.Comment
	var total int64

	db.Model(&models.Comment{}).Where("product_id = ? AND parent_id IS NULL", pid).Count(&total)

	if err := db.Where("product_id = ? AND parent_id IS NULL", pid).
		Preload("User").
		Preload("Replies", func(db *gorm.DB) *gorm.DB {
			return db.Preload("User").Order("created_at asc")
		}).
		Order("created_at desc").
		Limit(limit).
		Offset(offset).
		Find(&comments).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to fetch comments"})
		return
	}

	hasNext := int64(page*limit) < total

	c.JSON(http.StatusOK, gin.H{
		"comments": comments,
		"page":     page,
		"next":     hasNext,
		"total":    total,
	})
}
