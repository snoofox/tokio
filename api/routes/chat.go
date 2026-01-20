package routes

import (
	"api/models"
	"api/util"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type ChatMessage struct {
	Role    string `json:"role"`
	Content any    `json:"content"`
}

type ChatRequest struct {
	Messages       []ChatMessage `json:"messages" binding:"required"`
	Stream         bool          `json:"stream"`
	ConversationID uint          `json:"conversationId"`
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

	if err := checkRateLimit(db, userIDUint); err != nil {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "Rate limit exceeded. Max 10 messages per day."})
		return
	}

	var req ChatRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request"})
		return
	}

	var conv models.Conversation
	if req.ConversationID > 0 {
		if err := db.Where("id = ? AND user_id = ?", req.ConversationID, userIDUint).First(&conv).Error; err != nil {
			c.JSON(404, gin.H{"error": "Conversation not found"})
			return
		}
	} else {
		title := "New Conversation"
		if len(req.Messages) > 0 {
			switch v := req.Messages[0].Content.(type) {
			case string:
				if len(v) > 30 {
					title = v[:30] + "..."
				} else {
					title = v
				}
			}
		}
		conv = models.Conversation{UserID: userIDUint, Title: title}
		if err := db.Create(&conv).Error; err != nil {
			c.JSON(500, gin.H{"error": "Database error"})
			return
		}
	}

	c.Header("X-Conversation-Id", fmt.Sprintf("%d", conv.ID))

	var user models.User
	if err := db.First(&user, userIDUint).Error; err != nil {
		c.JSON(500, gin.H{"error": "User not found"})
		return
	}

	var msgs []models.Message
	db.Where("conversation_id = ?", conv.ID).Order("created_at ASC").Find(&msgs)

	allMsgs := make([]ChatMessage, 0, len(msgs)+len(req.Messages))
	for _, msg := range msgs {
		var content any = msg.Content
		var imgs []string
		if len(msg.Images) > 0 {
			_ = json.Unmarshal(msg.Images, &imgs)
		}
		if len(imgs) > 0 {
			parts := []map[string]any{}
			if msg.Content != "" {
				parts = append(parts, map[string]any{"type": "text", "text": msg.Content})
			}
			for _, img := range imgs {
				parts = append(parts, map[string]any{
					"type":      "image_url",
					"image_url": map[string]string{"url": img},
				})
			}
			content = parts
		}
		allMsgs = append(allMsgs, ChatMessage{
			Role:    msg.Role,
			Content: content,
		})
	}
	allMsgs = append(allMsgs, req.Messages...)

	systemPrompt := fmt.Sprintf(`You are Tokio, an AI fashion stylist. Help users with fashion advice and product recommendations.
User Context:
- Age: %d
- Gender: %s
- Preferences: %s

Available tools:
- search_products: Search for fashion products in the database

Be helpful, friendly, and provide personalized fashion advice.`, user.Age, user.Gender, string(user.Pref))

	messages := []ChatMessage{{Role: "system", Content: systemPrompt}}
	messages = append(messages, allMsgs...)

	tools := []Tool{
		{
			Type: "function",
			Function: Function{
				Name:        "search_products",
				Description: "Search for fashion products by title, brand, category, or fabric",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"query": map[string]any{
							"type":        "string",
							"description": "Search query for products",
						},
					},
					"required": []string{"query"},
				},
			},
		},
	}

	openaiReq := OpenAIRequest{
		Model:    "gpt-4o-mini",
		Messages: messages,
		Stream:   req.Stream,
		Tools:    tools,
	}

	reqBody, err := json.Marshal(openaiReq)
	if err != nil {
		c.JSON(500, gin.H{"error": "Failed to marshal request"})
		return
	}

	client := &http.Client{Timeout: 30 * time.Second}
	httpReq, err := http.NewRequest("POST", "https://api.openai.com/v1/chat/completions", bytes.NewBuffer(reqBody))
	if err != nil {
		c.JSON(500, gin.H{"error": "Failed to create request"})
		return
	}

	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+os.Getenv("OPENAI_API_KEY"))

	resp, err := client.Do(httpReq)
	if err != nil {
		slog.Error("OpenAI request failed", "error", err)
		c.JSON(500, gin.H{"error": "AI service unavailable"})
		return
	}
	defer resp.Body.Close()

	if req.Stream {
		c.Header("Content-Type", "text/event-stream")
		c.Header("Cache-Control", "no-cache")
		c.Header("Connection", "keep-alive")
		c.Header("Access-Control-Allow-Origin", "*")

		_, err = io.Copy(c.Writer, resp.Body)
		if err != nil {
			slog.Error("Stream copy failed", "error", err)
		}
	} else {
		body, err := io.ReadAll(resp.Body)
		if err != nil {
			c.JSON(500, gin.H{"error": "Failed to read response"})
			return
		}

		var openaiResp map[string]any
		if err := json.Unmarshal(body, &openaiResp); err != nil {
			c.JSON(500, gin.H{"error": "Failed to parse response"})
			return
		}

		if choices, ok := openaiResp["choices"].([]any); ok && len(choices) > 0 {
			if choice, ok := choices[0].(map[string]any); ok {
				if message, ok := choice["message"].(map[string]any); ok {
					if content, ok := message["content"].(string); ok && content != "" {
						// Save User messages (req.Messages)
						for _, msg := range req.Messages {
							var contentStr string
							var images []string
							switch v := msg.Content.(type) {
							case string:
								contentStr = v
							case []any:
								for _, item := range v {
									if m, ok := item.(map[string]any); ok {
										if t, _ := m["type"].(string); t == "text" {
											if txt, _ := m["text"].(string); txt != "" {
												contentStr += txt
											}
										} else if t == "image_url" {
											if imgUrlObj, ok := m["image_url"].(map[string]any); ok {
												if url, ok := imgUrlObj["url"].(string); ok {
													images = append(images, url)
												}
											}
										}
									}
								}
							}
							imgsJSON, _ := json.Marshal(images)
							if len(images) == 0 {
								imgsJSON = nil
							}
							db.Create(&models.Message{
								ConversationID: conv.ID,
								Role:           msg.Role,
								Content:        contentStr,
								Images:         models.JSONB(imgsJSON),
							})
						}

						// Save Assistant message
						db.Create(&models.Message{
							ConversationID: conv.ID,
							Role:           "assistant",
							Content:        content,
						})
					}
				}
			}
		}
		c.JSON(resp.StatusCode, openaiResp)
	}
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
	db.Where("conversation_id = ?", conv.ID).Order("created_at ASC").Find(&msgs)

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

type OpenAIRequest struct {
	Model    string        `json:"model"`
	Messages []ChatMessage `json:"messages"`
	Stream   bool          `json:"stream"`
	Tools    []Tool        `json:"tools,omitempty"`
}

type Tool struct {
	Type     string   `json:"type"`
	Function Function `json:"function"`
}

type Function struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Parameters  any    `json:"parameters"`
}

func checkRateLimit(db *gorm.DB, userID uint) error {
	var rl models.RateLimit
	today := time.Now().Truncate(24 * time.Hour)

	err := db.Where("user_id = ?", userID).First(&rl).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			rl = models.RateLimit{
				UserID:    userID,
				Count:     1,
				ResetDate: today,
			}
			return db.Create(&rl).Error
		}
		return err
	}

	if rl.ResetDate.Before(today) {
		rl.Count = 1
		rl.ResetDate = today
		return db.Save(&rl).Error
	}

	if rl.Count >= 10 {
		return fmt.Errorf("rate limit exceeded")
	}

	rl.Count++
	return db.Save(&rl).Error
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
