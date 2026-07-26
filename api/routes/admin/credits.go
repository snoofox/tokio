package admin

import (
	"api/models"
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type creditStats struct {
	TotalUsers         int64   `json:"total_users"`
	UsersWithCredits   int64   `json:"users_with_credits"`
	TotalPurchasers    int64   `json:"total_purchasers"`
	TotalRevenue       float64 `json:"total_revenue"`
	TotalCreditsIssued float64 `json:"total_credits_issued"`
	TotalCreditsSpent  float64 `json:"total_credits_spent"`
}

type spendBreakdown struct {
	Kind  string  `json:"kind"`
	Total float64 `json:"total"`
	Count int64   `json:"count"`
}

type topUser struct {
	UserID  uint    `json:"user_id"`
	Email   string  `json:"email"`
	Name    string  `json:"name"`
	Balance float64 `json:"balance"`
	Spent   float64 `json:"spent"`
}

func GetCreditAnalytics(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var (
		stats    creditStats
		mu       sync.Mutex
		wg       sync.WaitGroup
		firstErr error
	)

	fail := func(err error) {
		mu.Lock()
		if firstErr == nil {
			firstErr = err
		}
		mu.Unlock()
	}

	// Six independent aggregations run concurrently — each writes to a distinct field.
	wg.Add(6)
	go func() {
		defer wg.Done()
		if err := db.Model(&models.User{}).Count(&stats.TotalUsers).Error; err != nil {
			fail(err)
		}
	}()
	go func() {
		defer wg.Done()
		if err := db.Model(&models.Wallet{}).Where("balance > 0").Count(&stats.UsersWithCredits).Error; err != nil {
			fail(err)
		}
	}()
	go func() {
		defer wg.Done()
		if err := db.Model(&models.Transaction{}).Where("kind = ?", "purchase").Distinct("user_id").Count(&stats.TotalPurchasers).Error; err != nil {
			fail(err)
		}
	}()
	go func() {
		defer wg.Done()
		if err := db.Model(&models.PaymentHistory{}).Where("status = ?", "succeeded").Select("COALESCE(SUM(amount), 0)").Scan(&stats.TotalRevenue).Error; err != nil {
			fail(err)
		}
	}()
	go func() {
		defer wg.Done()
		if err := db.Model(&models.Transaction{}).Where("delta > 0").Select("COALESCE(SUM(delta), 0)").Scan(&stats.TotalCreditsIssued).Error; err != nil {
			fail(err)
		}
	}()
	go func() {
		defer wg.Done()
		if err := db.Model(&models.Transaction{}).Where("delta < 0").Select("COALESCE(ABS(SUM(delta)), 0)").Scan(&stats.TotalCreditsSpent).Error; err != nil {
			fail(err)
		}
	}()
	wg.Wait()

	if firstErr != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "stats query failed"})
		return
	}

	var breakdown []spendBreakdown
	if err := db.Model(&models.Transaction{}).
		Where("delta < 0").
		Select("kind, ABS(SUM(delta)) as total, COUNT(*) as count").
		Group("kind").
		Order("total DESC").
		Scan(&breakdown).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "breakdown query failed"})
		return
	}

	var topSpenders []topUser
	if err := db.Raw(`
		SELECT t.user_id, u.email, u.name, COALESCE(ABS(SUM(t.delta)), 0) as spent
		FROM transactions t
		JOIN users u ON u.id = t.user_id
		WHERE t.delta < 0 AND t.deleted_at IS NULL AND u.deleted_at IS NULL
		GROUP BY t.user_id, u.email, u.name
		ORDER BY spent DESC
		LIMIT 10
	`).Scan(&topSpenders).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "top spenders query failed"})
		return
	}

	var topBalances []topUser
	if err := db.Raw(`
		SELECT w.user_id, u.email, u.name, w.balance
		FROM wallets w
		JOIN users u ON u.id = w.user_id
		WHERE w.deleted_at IS NULL AND u.deleted_at IS NULL
		ORDER BY w.balance DESC
		LIMIT 10
	`).Scan(&topBalances).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "top balances query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"stats":           stats,
		"spend_breakdown": breakdown,
		"top_spenders":    topSpenders,
		"top_balances":    topBalances,
	})
}

func GetCreditTransactions(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var txs []struct {
		models.Transaction
		Email string
		Name  string
	}
	// deleted_at check in ON clause keeps transactions for soft-deleted users (LEFT JOIN intent preserved)
	res, err := paginate(ctx, db.Model(&models.Transaction{}).
		Select("transactions.*, users.email, users.name").
		Joins("LEFT JOIN users ON users.id = transactions.user_id AND users.deleted_at IS NULL"), &txs)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"transactions": txs,
		"page":         res.Page,
		"total":        res.Total,
		"pages":        int(res.Pages),
	})
}

func GrantCredits(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in struct {
		UserID uint    `json:"user_id" binding:"required"`
		Amount float64 `json:"amount" binding:"required"`
		Note   string  `json:"note"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if in.Amount == 0 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "amount cannot be zero"})
		return
	}

	var result models.Transaction
	err := db.Transaction(func(tx *gorm.DB) error {
		var wallet models.Wallet
		if err := tx.Where("user_id = ?", in.UserID).FirstOrCreate(&wallet, models.Wallet{UserID: in.UserID}).Error; err != nil {
			return err
		}

		ref := in.Note
		if ref == "" {
			ref = "admin grant"
		}
		result = models.Transaction{UserID: &in.UserID, Delta: in.Amount, Kind: "grant", Ref: ref}
		if err := tx.Create(&result).Error; err != nil {
			return err
		}

		return tx.Model(&wallet).UpdateColumn("balance", gorm.Expr("balance + ?", in.Amount)).Error
	})
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "grant failed: " + err.Error()})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "credits granted", "transaction": result})
}
