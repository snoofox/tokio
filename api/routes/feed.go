package routes

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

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
	var products []models.Product
	if err := db.Where("id IN ?", ids).Find(&products).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db query failed", "error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"page":     page,
		"products": products,
		"next":     nextOffset != nil,
	})
}
