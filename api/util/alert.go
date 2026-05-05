package util

import (
	"api/config"
	"api/models"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"firebase.google.com/go/v4/messaging"
	"github.com/jackc/pgx/v5"
	"gorm.io/gorm"
)

func AlertWorker(ctx context.Context, db *gorm.DB, fcm *messaging.Client) {
	if fcm == nil {
		return
	}

	go func() {
		for {
			select {
			case <-ctx.Done():
				return
			default:
			}

			c, err := pgx.Connect(ctx, config.Get().DatabaseURL)
			if err != nil {
				slog.Error("alert_worker_conn_err", "err", err)
				select {
				case <-ctx.Done():
					return
				case <-time.After(5 * time.Second):
					continue
				}
			}

			if _, err := c.Exec(ctx, "LISTEN price_drop"); err != nil {
				c.Close(ctx)
				slog.Error("alert_worker_listen_err", "err", err)
				select {
				case <-ctx.Done():
					return
				case <-time.After(5 * time.Second):
					continue
				}
			}

			for {
				n, err := c.WaitForNotification(ctx)
				if err != nil {
					break
				}

				var d struct {
					ID       string  `json:"id"`
					Price    float64 `json:"price"`
					Currency string  `json:"currency"`
					Title    string  `json:"title"`
				}
				if json.Unmarshal([]byte(n.Payload), &d) != nil {
					continue
				}

				var as []models.PriceAlert
				if db.Preload("User").Where("product_id = ? AND target_price >= ? AND is_active = ?", d.ID, d.Price, true).Find(&as).Error != nil || len(as) == 0 {
					continue
				}

				var msgs []*messaging.Message
				for _, a := range as {
					if !a.User.Notify || a.User.PushToken == "" {
						continue
					}

					msgs = append(msgs, &messaging.Message{
						Token: a.User.PushToken,
						Notification: &messaging.Notification{
							Title: "Price Drop! 📉",
							Body:  fmt.Sprintf("%s is now %s%.0f.", d.Title, d.Currency, d.Price),
						},
						Data: map[string]string{"pid": a.ProductID, "type": "price_alert"},
					})
					db.Model(&a).Update("is_active", false)
				}

				if len(msgs) > 0 {
					fcm.SendEach(ctx, msgs)
				}
			}
			c.Close(ctx)
			select {
			case <-ctx.Done():
				return
			case <-time.After(2 * time.Second):
			}
		}
	}()
}
