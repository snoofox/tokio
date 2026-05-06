package admin

import (
	"api/models"
	"context"
	"fmt"
	"log/slog"
	"net/http"

	"firebase.google.com/go/v4/messaging"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type notifIn struct {
	UserID uint           `json:"userId"` // 0 for all users
	Title  string         `json:"title" binding:"required"`
	Body   string         `json:"body" binding:"required"`
	Data   map[string]any `json:"data"`
}

func SendNotification(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	fcmRaw, ok := c.Get("fcm")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "FCM client not initialized"})
		return
	}
	fcm := fcmRaw.(*messaging.Client)

	var in notifIn
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}

	var tokens []string
	if in.UserID != 0 {
		var user models.User
		if err := db.First(&user, in.UserID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
			return
		}
		if !user.Notify {
			c.JSON(http.StatusBadRequest, gin.H{"error": "user has disabled notifications"})
			return
		}
		if user.PushToken != "" {
			tokens = append(tokens, user.PushToken)
		}
	} else {
		db.Model(&models.User{}).Where("push_token IS NOT NULL AND push_token != ? AND notify = ?", "", true).Pluck("push_token", &tokens)
	}

	if len(tokens) == 0 {
		c.JSON(http.StatusOK, gin.H{"message": "no registered tokens found", "count": 0})
		return
	}

	fcmData := make(map[string]string)
	for k, v := range in.Data {
		fcmData[k] = fmt.Sprintf("%v", v)
	}

	successCount := 0
	for i := 0; i < len(tokens); i += 500 {
		chunk := tokens[i:min(i+500, len(tokens))]
		var messages []*messaging.Message
		for _, token := range chunk {
			messages = append(messages, &messaging.Message{
				Token: token,
				Notification: &messaging.Notification{
					Title: in.Title,
					Body:  in.Body,
				},
				Data: fcmData,
			})
		}

		response, err := fcm.SendEach(context.Background(), messages)
		if err != nil {
			slog.Error("FCM send failed", "error", err)
			continue
		}
		successCount += response.SuccessCount
	}

	c.JSON(http.StatusOK, gin.H{
		"message":      "notifications sent",
		"total_tokens": len(tokens),
		"success":      successCount,
	})
}
