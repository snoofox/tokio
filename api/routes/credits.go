package routes

import (
	"api/libs"
	"api/models"
	"api/utils"
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"google.golang.org/api/androidpublisher/v3"
	"gorm.io/gorm"
)

func GetCredits(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}

	var w models.Wallet
	err := db.Where("user_id = ?", uid).First(&w).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		ctx.JSON(http.StatusOK, gin.H{"balance": 0, "transactions": []models.Transaction{}, "total_spent": 0, "total_energy": 0, "has_next": false})
		return
	}
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch balance"})
		return
	}

	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
	if limit < 1 {
		limit = 20
	}
	offset := (page - 1) * limit

	var txs []models.Transaction
	db.Where("user_id = ?", uid).Order("created_at desc").Offset(offset).Limit(limit).Find(&txs)

	var total int64
	db.Model(&models.Transaction{}).Where("user_id = ?", uid).Count(&total)

	var totalSpent float64
	db.Model(&models.Transaction{}).Where("user_id = ? AND delta < 0", uid).Select("COALESCE(SUM(ABS(delta)), 0)").Scan(&totalSpent)

	var totalEnergy int64
	db.Model(&models.Transaction{}).Where("user_id = ? AND kind = 'spend_tokens'", uid).
		Select("COALESCE(SUM(CAST(metadata->>'tokens' AS INTEGER)), 0)").Scan(&totalEnergy)

	ctx.JSON(http.StatusOK, gin.H{
		"balance":      w.Balance,
		"transactions": txs,
		"total_spent":  totalSpent,
		"total_energy": totalEnergy,
		"has_next":     int64(page*limit) < total,
	})
}

func GetPacks(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	var packs []models.Pack
	if err := db.Where("active = ? AND currency = ?", true, user.Currency).Find(&packs).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch packs"})
		return
	}

	ctx.JSON(http.StatusOK, packs)
}

type purchasePackReq struct {
	PackID        uint   `json:"pack_id" binding:"required"`
	Platform      string `json:"platform" binding:"required"`
	PurchaseToken string `json:"purchase_token" binding:"required"`
	PackageName   string `json:"package_name"`
	TransactionID string `json:"transaction_id"`
}

func PurchasePack(ctx *gin.Context) {
	var req purchasePackReq
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}

	db := ctx.MustGet("db").(*gorm.DB)
	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}

	var pack models.Pack
	if err := db.First(&pack, req.PackID).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "pack not found"})
		return
	}

	transactionID := req.TransactionID

	switch req.Platform {
	case "google":
		if pack.GoogleID == nil || req.PurchaseToken == "" || req.PackageName == "" {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "missing google billing parameters"})
			return
		}

		svc := ctx.MustGet("androidpub").(*androidpublisher.Service)
		// Consumable IAP uses Products.Get, not Subscriptionsv2 — one-shot, no renewal state.
		purchase, err := svc.Purchases.Products.Get(req.PackageName, *pack.GoogleID, req.PurchaseToken).Do()
		if err != nil {
			slog.Error("google_iap_verify_err", "err", err)
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid purchase token"})
			return
		}
		// purchaseState 0 = purchased, 1 = cancelled
		if purchase.PurchaseState != 0 {
			ctx.JSON(http.StatusPaymentRequired, gin.H{"error": "purchase not completed"})
			return
		}
		transactionID = req.PurchaseToken

	case "apple":
		// TODO: App Store Server API consumable verification.
		ctx.JSON(http.StatusNotImplemented, gin.H{"error": "apple in-app purchases are not supported yet"})
		return
	default:
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "unsupported platform"})
		return
	}

	err := db.Transaction(func(tx *gorm.DB) error {
		if err := libs.Grant(tx, uint(uid), pack.Credits, "purchase", transactionID); err != nil {
			return err
		}

		pid := pack.ID
		u := uint(uid)
		return tx.Create(&models.PaymentHistory{
			UserID:        &u,
			PackID:        &pid,
			Amount:        pack.Price,
			Currency:      pack.Currency,
			Status:        "succeeded",
			Platform:      req.Platform,
			TransactionID: transactionID,
		}).Error
	})

	if err != nil {
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			if req.Platform == "google" {
				svc := ctx.MustGet("androidpub").(*androidpublisher.Service)
				_ = svc.Purchases.Products.Consume(req.PackageName, *pack.GoogleID, req.PurchaseToken).Do()
			}
			// Already processed. Return 200 so the mobile app stops retrying.
			ctx.JSON(http.StatusOK, gin.H{"message": "purchase already processed"})
			return
		}
		slog.Error("purchase_pack_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to record purchase"})
		return
	}

	if req.Platform == "google" {
		svc := ctx.MustGet("androidpub").(*androidpublisher.Service)
		if cErr := svc.Purchases.Products.Consume(req.PackageName, *pack.GoogleID, req.PurchaseToken).Do(); cErr != nil {
			slog.Error("google_iap_consume_err", "err", cErr)
		}
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "credits added successfully"})
}
