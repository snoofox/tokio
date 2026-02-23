package admin

import (
	"api/config"
	"api/models"
	"api/util"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
)

type NotificationRequest struct {
	UserID uint                   `json:"userId"` // 0 for all users
	Title  string                 `json:"title" binding:"required"`
	Body   string                 `json:"body" binding:"required"`
	Data   map[string]interface{} `json:"data"`
}

func SendNotification(c *gin.Context) {
	db := util.GetDB(c)
	cfg := config.Get()
	var in NotificationRequest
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
		if user.PushToken != "" {
			tokens = append(tokens, user.PushToken)
		}
	} else {
		db.Model(&models.User{}).Where("push_token IS NOT NULL AND push_token != ?", "").Pluck("push_token", &tokens)
	}

	if len(tokens) == 0 {
		c.JSON(http.StatusOK, gin.H{"message": "no registered tokens found", "count": 0})
		return
	}

	// Expo allows up to 100 messages per chunk
	for i := 0; i < len(tokens); i += 100 {
		end := i + 100
		if end > len(tokens) {
			end = len(tokens)
		}

		chunk := tokens[i:end]
		var messages []interface{}
		for _, token := range chunk {
			messages = append(messages, map[string]interface{}{
				"to":    token,
				"title": in.Title,
				"body":  in.Body,
				"data":  in.Data,
			})
		}

		jsonData, _ := json.Marshal(messages)
		req, _ := http.NewRequest("POST", "https://exp.host/--/api/v2/push/send", bytes.NewBuffer(jsonData))
		req.Header.Set("Content-Type", "application/json")
		if cfg.ExpoAccessToken != "" {
			req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", cfg.ExpoAccessToken))
		}

		client := &http.Client{}
		_, _ = client.Do(req)
	}

	c.JSON(http.StatusOK, gin.H{"message": "notifications sent", "count": len(tokens)})
}
