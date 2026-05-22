package admin

import (
	"api/models"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func GetPaymentHistory(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.PaymentHistory{})

	if userID := ctx.Query("userId"); userID != "" {
		q = q.Where("user_id = ?", userID)
	}
	if status := ctx.Query("status"); status != "" {
		q = q.Where("status = ?", status)
	}

	var payments []models.PaymentHistory
	res, err := paginate(ctx, q, &payments)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"payments": payments, "page": res.Page, "total": res.Total, "pages": res.Pages})
}
