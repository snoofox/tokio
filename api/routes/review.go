package routes

import (
	"api/models"
	"api/util"
	"context"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type ReviewRequest struct {
	ProductID string   `json:"product_id" binding:"required"`
	Rating    int      `json:"rating" binding:"required,min=1,max=5"`
	Text      string   `json:"text"`
	Images    []string `json:"images"`
}

type ReplyRequest struct {
	ReviewID uint   `json:"review_id" binding:"required"`
	Text     string `json:"text" binding:"required"`
	ParentID *uint  `json:"parent_id"`
}

func uid(c *gin.Context) (uint, bool) {
	s, ok := c.Get("uid")
	if !ok {
		return 0, false
	}
	n, err := strconv.ParseUint(s.(string), 10, 32)
	if err != nil {
		return 0, false
	}
	return uint(n), true
}

func dbFrom(c *gin.Context) (*gorm.DB, bool) {
	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return nil, false
	}
	return d.(*gorm.DB), true
}

func AddReview(c *gin.Context) {
	var req ReviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid request"})
		return
	}
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	uid, ok := uid(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}
	var p models.Product
	if err := db.First(&p, "id = ?", req.ProductID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}
	var existing models.Review
	if err := db.Where("user_id = ? AND product_id = ?", uid, req.ProductID).First(&existing).Error; err == nil {
		c.JSON(http.StatusConflict, gin.H{"message": "you have already reviewed this product"})
		return
	}
	rev := models.Review{
		UserID:    uid,
		ProductID: req.ProductID,
		Rating:    req.Rating,
		Text:      req.Text,
		Status:    "approved",
	}
	if err := db.Create(&rev).Error; err != nil {
		slog.Error("create review", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to create review"})
		return
	}
	if len(req.Images) > 0 {
		imgs := make([]models.ReviewImage, len(req.Images))
		for i, url := range req.Images {
			imgs[i] = models.ReviewImage{ReviewID: rev.ID, URL: url}
		}
		if err := db.Create(&imgs).Error; err != nil {
			slog.Error("save review images", "err", err)
		}
		rev.Images = imgs
	}
	if err := db.Preload("User").Preload("Images").First(&rev, rev.ID).Error; err != nil {
		slog.Error("load review", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to load review"})
		return
	}

	// Trigger embedding update
	score := int64(20)
	var count int64
	db.Model(&models.Event{}).Where("user_id = ?", uid).Count(&count)

	threshold := int64(50)
	if count <= 5 {
		threshold = 10
	}

	should, _ := util.CheckActivity(context.Background(), uid, score, threshold)
	if should {
		go util.QueueEmbedding(context.Background(), uid)
	}

	c.JSON(http.StatusOK, gin.H{"message": "review added", "review": rev})
}

func GetReviews(c *gin.Context) {
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	pid := c.Param("id")
	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be a positive integer"})
		return
	}
	limit := 10
	offset := (page - 1) * limit

	var reviews []models.Review
	var total int64
	db.Model(&models.Review{}).Where("product_id = ? AND status = 'approved'", pid).Count(&total)

	if err := db.Where("product_id = ? AND status = 'approved'", pid).
		Preload("User").Preload("Images").
		Order("created_at desc").Limit(limit).Offset(offset).
		Find(&reviews).Error; err != nil {
		slog.Error("fetch reviews", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to fetch reviews"})
		return
	}

	// batch reply counts
	rids := make([]uint, len(reviews))
	for i, r := range reviews {
		rids[i] = r.ID
	}
	type replyCnt struct {
		ReviewID uint
		Cnt      int64
	}
	var replyRows []replyCnt
	if len(rids) > 0 {
		db.Model(&models.ReviewReply{}).
			Select("review_id, COUNT(*) as cnt").
			Where("review_id IN ?", rids).
			Group("review_id").Scan(&replyRows)
	}
	replyMap := make(map[uint]int64)
	for _, r := range replyRows {
		replyMap[r.ReviewID] = r.Cnt
	}

	type reviewOut struct {
		models.Review
		ReplyCount int64 `json:"ReplyCount"`
	}
	out := make([]reviewOut, len(reviews))
	for i, r := range reviews {
		out[i] = reviewOut{Review: r, ReplyCount: replyMap[r.ID]}
	}

	// rating summary
	var avg struct {
		Avg   *float64
		Total int64
	}
	db.Model(&models.Review{}).
		Select("AVG(rating) as avg, COUNT(*) as total").
		Where("product_id = ? AND status = 'approved'", pid).
		Scan(&avg)
	counts := make(map[int]int64)
	type cnt struct {
		Rating int
		Count  int64
	}
	var crs []cnt
	db.Model(&models.Review{}).
		Select("rating, COUNT(*) as count").
		Where("product_id = ? AND status = 'approved'", pid).
		Group("rating").Scan(&crs)
	for _, x := range crs {
		counts[x.Rating] = x.Count
	}
	a := 0.0
	if avg.Avg != nil {
		a = *avg.Avg
	}

	c.JSON(http.StatusOK, gin.H{
		"reviews": out,
		"summary": gin.H{"average": a, "total": avg.Total, "counts": counts},
		"page":    page,
		"next":    int64(page*limit) < total,
		"total":   total,
	})
}

func GetMyReview(c *gin.Context) {
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	uid, ok := uid(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}
	pid := c.Param("id")
	var rev models.Review
	if err := db.Where("user_id = ? AND product_id = ?", uid, pid).
		Preload("User").Preload("Images").First(&rev).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "no review found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"review": rev})
}

func DeleteReview(c *gin.Context) {
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	uid, ok := uid(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}
	rid := c.Param("id")
	var rev models.Review
	if err := db.Where("id = ? AND user_id = ?", rid, uid).First(&rev).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "review not found"})
		return
	}
	db.Where("review_id = ?", rev.ID).Delete(&models.ReviewReply{})
	db.Where("review_id = ?", rev.ID).Delete(&models.ReviewImage{})
	if err := db.Delete(&rev).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to delete review"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "review deleted"})
}

// Replies

func AddReply(c *gin.Context) {
	var req ReplyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid request"})
		return
	}
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	uid, ok := uid(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}
	var rev models.Review
	if err := db.First(&rev, "id = ? AND status = 'approved'", req.ReviewID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "review not found"})
		return
	}
	reply := models.ReviewReply{
		UserID:   uid,
		ReviewID: req.ReviewID,
		Text:     req.Text,
		ParentID: req.ParentID,
	}
	if err := db.Create(&reply).Error; err != nil {
		slog.Error("create reply", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to create reply"})
		return
	}
	db.Preload("User").First(&reply, reply.ID)
	c.JSON(http.StatusOK, gin.H{"message": "reply added", "reply": reply})
}

func GetReplies(c *gin.Context) {
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	rid := c.Param("id")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit := 20
	offset := (page - 1) * limit
	var replies []models.ReviewReply
	var total int64
	db.Model(&models.ReviewReply{}).Where("review_id = ? AND parent_id IS NULL", rid).Count(&total)
	if err := db.Where("review_id = ? AND parent_id IS NULL", rid).
		Preload("User").
		Preload("Replies", func(db *gorm.DB) *gorm.DB {
			return db.Preload("User").Order("created_at asc")
		}).
		Order("created_at desc").
		Limit(limit).Offset(offset).
		Find(&replies).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to fetch replies"})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"replies": replies,
		"page":    page,
		"next":    int64(page*limit) < total,
		"total":   total,
	})
}

func DeleteReply(c *gin.Context) {
	db, ok := dbFrom(c)
	if !ok {
		return
	}
	uid, ok := uid(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}
	rid := c.Param("id")
	var reply models.ReviewReply
	if err := db.Where("id = ? AND user_id = ?", rid, uid).First(&reply).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "reply not found"})
		return
	}
	db.Where("parent_id = ?", reply.ID).Delete(&models.ReviewReply{})
	if err := db.Delete(&reply).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to delete reply"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "reply deleted"})
}
