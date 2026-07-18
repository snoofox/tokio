package admin

import (
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type pageRes struct {
	Page  int   `json:"page"`
	Total int64 `json:"total"`
	Pages int64 `json:"pages"`
}

func paginate(ctx *gin.Context, q *gorm.DB, dst any) (pageRes, error) {
	pg, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if pg < 1 {
		pg = 1
	}
	l, err := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
	if err != nil || l <= 0 {
		l = 20
	}
	off := (pg - 1) * l

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return pageRes{}, err
	}

	if err := q.Offset(off).Limit(l).Order("id desc").Find(dst).Error; err != nil {
		return pageRes{}, err
	}

	return pageRes{pg, total, (total + int64(l) - 1) / int64(l)}, nil
}
