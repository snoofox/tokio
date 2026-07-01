package routes

import (
	"api/models"
	"api/utils"
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"google.golang.org/api/androidpublisher/v3"
	"google.golang.org/api/option"
	"gorm.io/gorm"
)

func GetPlans(ctx *gin.Context) {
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

	var plans []models.Plan
	if err := db.Preload("Limits").Preload("Limits.Feature").Where("active = ? AND currency = ?", true, user.Region).Find(&plans).Error; err != nil {
		slog.Error("Failed to fetch subscription plans", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch plans"})
		return
	}

	ctx.JSON(http.StatusOK, plans)
}

func GetUserPlan(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}

	var sub models.UserPlan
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

type VerificationRequest struct {
	Platform      string `json:"platform" binding:"required"` // "apple" or "google"
	TransactionID string `json:"transaction_id" binding:"required"`
	PlanID        uint   `json:"plan_id" binding:"required"`
	PurchaseToken string `json:"purchase_token"`
	PackageName   string `json:"package_name"`
}

func VerifyPurchase(ctx *gin.Context) {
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

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	var plan models.Plan
	if err := db.First(&plan, req.PlanID).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "plan not found"})
		return
	}

	if plan.Currency != user.Region {
		ctx.JSON(http.StatusForbidden, gin.H{"error": "plan not available in your region"})
		return
	}

	if req.Platform == "google" {
		if plan.GoogleID == nil || req.PurchaseToken == "" || req.PackageName == "" {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "missing google billing parameters"})
			return
		}

		service, err := androidpublisher.NewService(context.Background(), option.WithCredentialsFile("adminsdk.json"))
		if err != nil {
			slog.Error("Failed to init androidpublisher service", "error", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to verify subscription"})
			return
		}

		_, err = service.Purchases.Subscriptions.Get(req.PackageName, *plan.GoogleID, req.PurchaseToken).Do()
		if err != nil {
			slog.Error("Failed to verify google subscription", "error", err)
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid purchase token"})
			return
		}
	} else if req.Platform == "apple" {
	}

	err := db.Transaction(func(tx *gorm.DB) error {
		var sub models.UserPlan
		res := tx.Where("user_id = ?", uid).First(&sub)

		status := "active"
		expiry := time.Now().AddDate(0, 1, 0)
		if plan.Interval == "yearly" {
			expiry = time.Now().AddDate(1, 0, 0)
		}

		if res.Error == gorm.ErrRecordNotFound {
			sub = models.UserPlan{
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
