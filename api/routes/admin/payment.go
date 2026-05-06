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
	res, err := paginate(c, q, &payments)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"payments": payments, "page": res.Page, "total": res.Total, "pages": res.Pages})
}
