package routes

import (
	"api/config"
	"api/models"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"google.golang.org/api/androidpublisher/v3"
	"google.golang.org/api/idtoken"
	"gorm.io/gorm"
)

type pubSubMessage struct {
	Message struct {
		Data      []byte `json:"data"`
		MessageID string `json:"messageId"`
	} `json:"message"`
	Subscription string `json:"subscription"`
}

type rtdn struct {
	Version                  string                    `json:"version"`
	PackageName              string                    `json:"packageName"`
	EventTimeMillis          string                    `json:"eventTimeMillis"`
	SubscriptionNotification *subscriptionNotification `json:"subscriptionNotification"`
}

type subscriptionNotification struct {
	Version          string `json:"version"`
	NotificationType int    `json:"notificationType"`
	PurchaseToken    string `json:"purchaseToken"`
	SubscriptionID   string `json:"subscriptionId"`
}

// https://developer.android.com/google/play/billing/rtdn-reference
const (
	ntRecovered            = 1
	ntRenewed              = 2
	ntCanceled             = 3
	ntPurchased            = 4
	ntOnHold               = 5
	ntInGracePeriod        = 6
	ntRestarted            = 7
	ntPriceChangeConfirmed = 8
	ntDeferred             = 9
	ntPaused               = 10
	ntPausedSchedule       = 11
	ntRevoked              = 12
	ntExpired              = 13
)

func GooglePlayWebhook(ctx *gin.Context) {
	if err := verifyPubSubJWT(ctx); err != nil {
		slog.Warn("GooglePlayWebhook: auth failed", "error", err)
		ctx.Status(http.StatusUnauthorized)
		return
	}

	var msg pubSubMessage
	if err := ctx.ShouldBindJSON(&msg); err != nil {
		slog.Warn("GooglePlayWebhook: malformed payload", "error", err)
		ctx.Status(http.StatusOK) // 200 so Pub/Sub doesn't retry a permanently bad message
		return
	}

	var n rtdn
	if err := json.Unmarshal(msg.Message.Data, &n); err != nil {
		slog.Warn("GooglePlayWebhook: json unmarshal failed", "error", err)
		ctx.Status(http.StatusOK)
		return
	}

	if n.SubscriptionNotification == nil {
		ctx.Status(http.StatusOK)
		return
	}

	sn := n.SubscriptionNotification
	slog.Info("GooglePlayWebhook", "type", sn.NotificationType, "token_prefix", sn.PurchaseToken[:min(8, len(sn.PurchaseToken))])

	db := ctx.MustGet("db").(*gorm.DB)
	svc := ctx.MustGet("androidpub").(*androidpublisher.Service)

	if err := handleSubscriptionNotification(db, svc, n.PackageName, sn); err != nil {
		slog.Error("GooglePlayWebhook: handler error", "error", err)
		ctx.Status(http.StatusInternalServerError) // 500 triggers Pub/Sub retry for transient failures
		return
	}

	ctx.Status(http.StatusOK)
}

// verifyPubSubJWT checks the OIDC token Google Pub/Sub attaches to every push.
// Uses context.Background() because idtoken.Validate makes outbound HTTP calls
// to fetch Google's public keys — the request context may already be cancelled
// by the time we reach this. Skipped when GOOGLE_PUBSUB_AUDIENCE is unset (dev).
func verifyPubSubJWT(ctx *gin.Context) error {
	audience := config.Get().GooglePubSubAudience
	if audience == "" {
		return nil
	}

	authHeader := ctx.GetHeader("Authorization")
	if !strings.HasPrefix(authHeader, "Bearer ") {
		return fmt.Errorf("missing or malformed Authorization header")
	}

	_, err := idtoken.Validate(context.Background(), strings.TrimPrefix(authHeader, "Bearer "), audience)
	return err
}

func handleSubscriptionNotification(db *gorm.DB, svc *androidpublisher.Service, pkg string, sn *subscriptionNotification) error {
	purchase, err := svc.Purchases.Subscriptionsv2.Get(pkg, sn.PurchaseToken).Do()
	if err != nil {
		return err
	}

	status := notifTypeToStatus(sn.NotificationType, purchase.SubscriptionState)

	var expiry time.Time
	if len(purchase.LineItems) > 0 && purchase.LineItems[0].ExpiryTime != "" {
		if t, err := time.Parse(time.RFC3339Nano, purchase.LineItems[0].ExpiryTime); err == nil {
			expiry = t
		}
	}

	var sub models.UserPlan
	err = db.Where("external_id = ?", sn.PurchaseToken).First(&sub).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		slog.Info("GooglePlayWebhook: no row for token, skipping")
		return nil
	}
	if err != nil {
		return err
	}

	sub.Status = status
	if !expiry.IsZero() {
		sub.CurrentPeriodEnd = expiry
	}
	if sn.NotificationType == ntCanceled {
		sub.CancelAtPeriodEnd = true
	}

	return db.Save(&sub).Error
}

func notifTypeToStatus(notifType int, state string) string {
	switch notifType {
	case ntRecovered, ntRenewed, ntPurchased, ntRestarted, ntInGracePeriod,
		ntCanceled, ntPriceChangeConfirmed, ntDeferred:
		return "active"
	case ntExpired, ntRevoked:
		return "expired"
	case ntOnHold, ntPaused, ntPausedSchedule:
		return "past_due"
	}

	switch state {
	case "SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD":
		return "active"
	case "SUBSCRIPTION_STATE_ON_HOLD", "SUBSCRIPTION_STATE_PAUSED":
		return "past_due"
	default:
		return "expired"
	}
}
