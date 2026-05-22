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

func SendNotification(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	fcmRaw, ok := ctx.Get("fcm")
	if !ok {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "FCM client not initialized"})
		return
	}
	fcm := fcmRaw.(*messaging.Client)

	var in notifIn
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}

	var tokens []string
	if in.UserID != 0 {
		var user models.User
		if err := db.First(&user, in.UserID).Error; err != nil {
			ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
			return
		}
		if !user.Notify {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "user has disabled notifications"})
			return
		}
		if user.PushToken != "" {
			tokens = append(tokens, user.PushToken)
		}
	} else {
		db.Model(&models.User{}).Where("push_token IS NOT NULL AND push_token != ? AND notify = ?", "", true).Pluck("push_token", &tokens)
	}

	if len(tokens) == 0 {
		ctx.JSON(http.StatusOK, gin.H{"message": "no registered tokens found", "count": 0})
		return
	}

	// map[string]string used for FCM Data payload
	fcmData := make(map[string]string)
	for k, v := range in.Data {
		fcmData[k] = fmt.Sprintf("%v", v)
	}

	success := 0
	for i := 0; i < len(tokens); i += 500 {
		chunk := tokens[i:min(i+500, len(tokens))]
		var msgs []*messaging.Message
		for _, tok := range chunk {
			msgs = append(msgs, &messaging.Message{
				Token: tok,
				Notification: &messaging.Notification{
					Title: in.Title,
					Body:  in.Body,
				},
				Data: fcmData,
			})
		}

		resp, err := fcm.SendEach(context.Background(), msgs)
		if err != nil {
			slog.Error("fcm_send_err", "err", err)
			continue
		}
		success += resp.SuccessCount
	}

	ctx.JSON(http.StatusOK, gin.H{
		"message": "notifications sent",
		"total":   len(tokens),
		"success": success,
	})
}
