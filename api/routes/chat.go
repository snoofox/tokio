package routes

import (
	"api/models"
	"api/util"
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

var AgentURL = getAgentURL()

func getAgentURL() string {
	url := os.Getenv("AGENT_URL")
	if url == "" {
		return "http://localhost:3003/api/agents/tokio-agent/stream"
	}
	return url
}

func GetConversations(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := convertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}

	var convs []models.Conversation
	db.Where("user_id = ?", userIDUint).Order("updated_at DESC").Find(&convs)

	type ConvResp struct {
		ID        uint      `json:"id"`
		Title     string    `json:"title"`
		CreatedAt time.Time `json:"createdAt"`
	}
	res := make([]ConvResp, len(convs))
	for i, c := range convs {
		res[i] = ConvResp{ID: c.ID, Title: c.Title, CreatedAt: c.CreatedAt}
	}
	c.JSON(200, res)
}

func GetChatHistory(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := convertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}

	convIDStr := c.Query("id")

	var conv models.Conversation
	if convIDStr != "" {
		id, _ := strconv.Atoi(convIDStr)
		if err := db.Where("id = ? AND user_id = ?", id, userIDUint).First(&conv).Error; err != nil {
			c.JSON(404, gin.H{"error": "Conversation not found"})
			return
		}
	} else {
		// Default to latest
		if err := db.Where("user_id = ?", userIDUint).Last(&conv).Error; err != nil {
			c.JSON(200, gin.H{"messages": []models.Message{}})
			return
		}
	}

	var msgs []models.Message
	db.Where("conversation_id = ?", conv.ID).Preload("SharedProduct").Order("created_at ASC").Find(&msgs)

	c.JSON(200, gin.H{"messages": msgs, "conversationId": conv.ID})
}

func ClearChatHistory(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := convertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}

	convIDStr := c.Query("id")

	if convIDStr != "" {
		id, _ := strconv.Atoi(convIDStr)
		db.Where("conversation_id = ? AND conversation_id IN (SELECT id FROM conversations WHERE user_id = ?)", id, userIDUint).Delete(&models.Message{})
		c.JSON(200, gin.H{"message": "Chat history cleared"})
	} else {
		c.JSON(400, gin.H{"error": "id required"})
	}
}

func DeleteConversation(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := convertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}

	convIDStr := c.Param("id")

	id, err := strconv.Atoi(convIDStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid conversation ID"})
		return
	}

	tx := db.Begin()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start transaction"})
		return
	}

	if err := tx.Where("conversation_id = ? AND conversation_id IN (SELECT id FROM conversations WHERE user_id = ?)", id, userIDUint).Delete(&models.Message{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete associated messages"})
		return
	}

	if err := tx.Where("id = ? AND user_id = ?", id, userIDUint).Delete(&models.Conversation{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete conversation"})
		return
	}

	tx.Commit()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to commit transaction"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Conversation deleted successfully"})
}

func Chat(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := convertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}

	var rateLimit models.RateLimit
	now := time.Now()
	if err := db.Where("user_id = ?", userIDUint).First(&rateLimit).Error; err != nil {
		rateLimit = models.RateLimit{UserID: userIDUint, Count: 0, ResetDate: now.Add(24 * time.Hour)}
		db.Create(&rateLimit)
	}

	if now.After(rateLimit.ResetDate) {
		rateLimit.Count = 0
		rateLimit.ResetDate = now.Add(24 * time.Hour)
		db.Save(&rateLimit)
	}

	if rateLimit.Count >= 50 {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "Rate limit exceeded"})
		return
	}

	var req struct {
		Messages       []map[string]string `json:"messages"`
		ConversationID uint                `json:"conversationId"`
		SharedProduct  any                 `json:"sharedProduct,omitempty"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	if len(req.Messages) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Messages required"})
		return
	}

	lastUserMsg := req.Messages[len(req.Messages)-1]["content"]

	var conv models.Conversation
	if req.ConversationID == 0 {
		conv = models.Conversation{
			UserID: userIDUint,
			Title:  lastUserMsg,
		}
		if len(conv.Title) > 100 {
			conv.Title = conv.Title[:97] + "..."
		}
		db.Create(&conv)
	} else {
		if err := db.Where("id = ? AND user_id = ?", req.ConversationID, userIDUint).First(&conv).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "Conversation not found"})
			return
		}
	}

	userMsg := models.Message{
		ConversationID: conv.ID,
		Role:           "user",
		Content:        lastUserMsg,
	}

	// If there's a shared product, extract the ID and store it
	if req.SharedProduct != nil {
		if productMap, ok := req.SharedProduct.(map[string]interface{}); ok {
			if idFloat, ok := productMap["id"].(float64); ok {
				productID := uint(idFloat)
				userMsg.SharedProductID = &productID
			}
		}
	}

	db.Create(&userMsg)

	var user models.User
	db.First(&user, userIDUint)

	requestContext := map[string]any{}
	if user.ID != 0 {
		requestContext["userId"] = userIDUint
		requestContext["userName"] = user.Name
		if user.Age > 0 {
			requestContext["userAge"] = user.Age
		}
		if user.Gender != "" {
			requestContext["userGender"] = user.Gender
		}
		if user.Pref != nil {
			requestContext["userPreferences"] = string(user.Pref)
		}
	}

	if req.SharedProduct != nil {
		requestContext["sharedProduct"] = req.SharedProduct
	}

	agentReqBody := map[string]any{
		"messages":       req.Messages,
		"requestContext": requestContext,
	}

	jsonData, _ := json.Marshal(agentReqBody)

	proxyReq, err := http.NewRequest("POST", AgentURL, bytes.NewBuffer(jsonData))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create proxy request"})
		return
	}
	proxyReq.Header.Set("Content-Type", "application/json")

	client := &http.Client{}
	resp, err := client.Do(proxyReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to contact agent"})
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		fmt.Printf("Agent error body: %s\n", string(body))
		c.JSON(resp.StatusCode, gin.H{"error": "Agent returned error", "details": string(body)})
		return
	}

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	flusher, ok := c.Writer.(http.Flusher)
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Streaming not supported"})
		return
	}

	fullContent := ""
	var products []any
	reader := bufio.NewReader(resp.Body)

	for {
		line, err := reader.ReadString('\n')
		if err != nil {
			if err == io.EOF {
				break
			}
			break
		}

		fmt.Fprint(c.Writer, line)
		flusher.Flush()

		if len(line) > 6 && line[:6] == "data: " {
			data := line[6:]
			if data != "[DONE]\n" && data != "[DONE]\r\n" {
				var event struct {
					Type    string `json:"type"`
					Payload any    `json:"payload"`
				}
				if err := json.Unmarshal([]byte(data), &event); err == nil {
					if event.Type == "text-delta" {
						if payload, ok := event.Payload.(map[string]any); ok {
							if text, ok := payload["text"].(string); ok {
								fullContent += text
							}
						}
					} else if event.Type == "tool-result" {
						if payload, ok := event.Payload.(map[string]any); ok {
							if result, ok := payload["result"].([]any); ok {
								products = append(products, result...)
							}
						}
					}
				}
			}
		}
	}

	if fullContent != "" || len(products) > 0 {
		var productsJSON models.JSONB
		if len(products) > 0 {
			pj, _ := json.Marshal(products)
			productsJSON = models.JSONB(pj)
		}

		agentMsg := models.Message{
			ConversationID: conv.ID,
			Role:           "assistant",
			Content:        fullContent,
			Products:       productsJSON,
		}
		db.Create(&agentMsg)

		if req.ConversationID == 0 {
			terminalData := map[string]any{
				"type": "finish",
				"payload": map[string]any{
					"conversationId": conv.ID,
				},
			}
			terminalJSON, _ := json.Marshal(terminalData)
			fmt.Fprintf(c.Writer, "data: %s\n\n", string(terminalJSON))
			flusher.Flush()
		}

		db.Model(&rateLimit).Update("count", rateLimit.Count+1)
	}
}

func convertUserID(userID any) (uint, error) {
	switch v := userID.(type) {
	case uint:
		return v, nil
	case string:
		parsedID, err := strconv.ParseUint(v, 10, 32)
		if err != nil {
			return 0, err
		}
		return uint(parsedID), nil
	default:
		return 0, fmt.Errorf("invalid user ID type: %T", v)
	}
}
