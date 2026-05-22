package routes

import (
	"api/models"
	"api/utils"
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func GetSubscriptionPlans(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var plans []models.SubscriptionPlan
	if err := db.Where("active = ?", true).Find(&plans).Error; err != nil {
		slog.Error("Failed to fetch subscription plans", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch plans"})
		return
	}

	ctx.JSON(http.StatusOK, plans)
}

func GetUserSubscription(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}

	var sub models.UserSubscription
	err := db.Preload("Plan").Where("user_id = ?", uid).First(&sub).Error
	if err == gorm.ErrRecordNotFound {
		ctx.JSON(http.StatusOK, gin.H{"subscribed": false})
		return
	} else if err != nil {
		slog.Error("Failed to fetch user subscription", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "error fetching subscription"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"subscribed":   sub.Status == "active",
		"subscription": sub,
	})
}

// VerificationRequest is a placeholder for the payload from mobile apps
type VerificationRequest struct {
	Platform      string `json:"platform" binding:"required"` // "apple" or "google"
	TransactionID string `json:"transaction_id" binding:"required"`
	PlanID        uint   `json:"plan_id" binding:"required"`
	// In a real scenario, you'd also receive a receipt token here
}

func VerifyAndRecordSubscription(ctx *gin.Context) {
	var req VerificationRequest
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

	// Fetch the plan
	var plan models.SubscriptionPlan
	if err := db.First(&plan, req.PlanID).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "plan not found"})
		return
	}

	// NOTE: In a production app, you MUST verify the receipt/transaction
	// with Apple/Google servers here before proceeding.
	// This code assumes the frontend verified it and is just reporting it.
	// THIS IS INSECURE FOR PRODUCTION.

	err := db.Transaction(func(tx *gorm.DB) error {
		// 1. Create/Update UserSubscription
		var sub models.UserSubscription
		res := tx.Where("user_id = ?", uid).First(&sub)

		status := "active"
		// Set expiration based on plan interval (simplistic)
		expiry := time.Now().AddDate(0, 1, 0) // default 1 month
		if plan.Interval == "yearly" {
			expiry = time.Now().AddDate(1, 0, 0)
		}

		if res.Error == gorm.ErrRecordNotFound {
			sub = models.UserSubscription{
				UserID:           uint(uid),
				PlanID:           plan.ID,
				Status:           status,
				ExternalID:       req.TransactionID,
				CurrentPeriodEnd: expiry,
			}
			if err := tx.Create(&sub).Error; err != nil {
				return err
			}
		} else {
			sub.PlanID = plan.ID
			sub.Status = status
			sub.ExternalID = req.TransactionID
			sub.CurrentPeriodEnd = expiry
			if err := tx.Save(&sub).Error; err != nil {
				return err
			}
		}

		// 2. Record Payment History
		u := uint(uid)
		history := models.PaymentHistory{
			UserID:        &u,
			PlanID:        plan.ID,
			Amount:        plan.Price,
			Currency:      plan.Currency,
			Status:        "succeeded",
			Platform:      req.Platform,
			TransactionID: req.TransactionID,
		}
		if err := tx.Create(&history).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		slog.Error("Failed to record subscription", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to record subscription"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "subscription recorded successfully"})
}
