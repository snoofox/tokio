package admin

import (
	"api/models"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func GetPaymentHistory(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	q := db.Model(&models.PaymentHistory{})

	if userID := c.Query("userId"); userID != "" {
		q = q.Where("user_id = ?", userID)
	}
	if status := c.Query("status"); status != "" {
		q = q.Where("status = ?", status)
	}

	var payments []models.PaymentHistory
	res := paginate(c, q, &payments)

	c.JSON(http.StatusOK, gin.H{"payments": payments, "page": res.Page, "total": res.Total, "pages": res.Pages})
}
