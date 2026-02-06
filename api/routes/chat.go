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

type MastraThread struct {
	ID        string    `json:"id" gorm:"primaryKey"`
	UserID    string    `json:"userId"`
	Title     string    `json:"title"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
	Metadata  []byte    `json:"metadata" gorm:"type:jsonb"`
}

func (MastraThread) TableName() string { return "mastra_threads" }

// Mastra message structure
type MastraMessage struct {
	ID        string    `json:"id" gorm:"primaryKey"`
	ThreadID  string    `json:"threadId"`
	Role      string    `json:"role"`
	Content   []byte    `json:"content" gorm:"type:jsonb"`
	CreatedAt time.Time `json:"createdAt"`
	Metadata  []byte    `json:"metadata" gorm:"type:jsonb"`
}

func (MastraMessage) TableName() string { return "mastra_messages" }

func GetConversations(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDStr := fmt.Sprintf("%v", userID)

	var threads []MastraThread
	db.Where("user_id = ?", userIDStr).Order("updated_at DESC").Find(&threads)

	type ConvResp struct {
		ID        string    `json:"id"`
		Title     string    `json:"title"`
		CreatedAt time.Time `json:"createdAt"`
	}
	res := make([]ConvResp, len(threads))
	for i, t := range threads {
		res[i] = ConvResp{ID: t.ID, Title: t.Title, CreatedAt: t.CreatedAt}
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

	userIDStr := fmt.Sprintf("%v", userID)
	threadID := c.Query("id")

	var thread MastraThread
	if threadID != "" {
		if err := db.Where("id = ? AND user_id = ?", threadID, userIDStr).First(&thread).Error; err != nil {
			c.JSON(404, gin.H{"error": "Thread not found"})
			return
		}
	} else {
		if err := db.Where("user_id = ?", userIDStr).Order("updated_at DESC").First(&thread).Error; err != nil {
			c.JSON(200, gin.H{"messages": []MastraMessage{}, "conversationId": ""})
			return
		}
	}

	var msgs []MastraMessage
	db.Where("thread_id = ?", thread.ID).Order("created_at ASC").Find(&msgs)

	// Parse content from JSONB
	type MessageResp struct {
		ID              string    `json:"id"`
		Role            string    `json:"role"`
		Content         string    `json:"content"`
		SharedProductId *uint     `json:"sharedProductId,omitempty"`
		CreatedAt       time.Time `json:"createdAt"`
	}
	resp := make([]MessageResp, len(msgs))
	for i, m := range msgs {
		var content []map[string]any
		json.Unmarshal(m.Content, &content)

		var metadata map[string]any
		if len(m.Metadata) > 0 {
			json.Unmarshal(m.Metadata, &metadata)
		}

		text := ""
		for _, c := range content {
			if c["type"] == "text" {
				if t, ok := c["text"].(string); ok {
					text += t
				}
			}
		}

		var sharedProductID *uint
		if metadata != nil {
			if id, ok := metadata["sharedProductId"].(float64); ok {
				uId := uint(id)
				sharedProductID = &uId
			}
		}

		resp[i] = MessageResp{
			ID:              m.ID,
			Role:            m.Role,
			Content:         text,
			SharedProductId: sharedProductID,
			CreatedAt:       m.CreatedAt,
		}
	}

	c.JSON(200, gin.H{"messages": resp, "conversationId": thread.ID})
}

func ClearChatHistory(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDStr := fmt.Sprintf("%v", userID)
	threadID := c.Query("id")

	if threadID == "" {
		c.JSON(400, gin.H{"error": "id required"})
		return
	}

	db.Where("thread_id = ? AND thread_id IN (SELECT id FROM mastra_threads WHERE user_id = ?)", threadID, userIDStr).Delete(&MastraMessage{})
	c.JSON(200, gin.H{"message": "Chat history cleared"})
}

func DeleteConversation(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDStr := fmt.Sprintf("%v", userID)
	threadID := c.Param("id")

	tx := db.Begin()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start transaction"})
		return
	}

	if err := tx.Where("thread_id = ?", threadID).Delete(&MastraMessage{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete messages"})
		return
	}

	if err := tx.Where("id = ? AND user_id = ?", threadID, userIDStr).Delete(&MastraThread{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete thread"})
		return
	}

	tx.Commit()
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
	userIDStr := fmt.Sprintf("%d", userIDUint)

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
		Messages      []map[string]any `json:"messages"`
		ThreadID      string           `json:"threadId"`
		SharedProduct any              `json:"sharedProduct,omitempty"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	if len(req.Messages) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Messages required"})
		return
	}

	var user models.User
	db.First(&user, userIDUint)

	requestContext := map[string]any{
		"userId": userIDStr,
	}
	if user.ID != 0 {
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

		// Add metadata to the last message if it's a user message
		if len(req.Messages) > 0 {
			lastIdx := len(req.Messages) - 1
			if role, ok := req.Messages[lastIdx]["role"].(string); ok && role == "user" {
				metadata := map[string]any{
					"sharedProduct": req.SharedProduct,
				}

				// Try to extract ID for easier retrieval
				if productMap, ok := req.SharedProduct.(map[string]any); ok {
					if id, ok := productMap["id"].(float64); ok {
						metadata["sharedProductId"] = uint(id)
					} else if id, ok := productMap["id"].(int); ok {
						metadata["sharedProductId"] = uint(id)
					}
				}

				req.Messages[lastIdx]["metadata"] = metadata
			}
		}
	}

	agentReqBody := map[string]any{
		"messages":       req.Messages,
		"threadId":       req.ThreadID,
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
	}

	db.Model(&rateLimit).Update("count", rateLimit.Count+1)
}

func convertUserID(userID any) (uint, error) {
	switch v := userID.(type) {
	case uint:
		return v, nil
	case string:
		var n uint64
		fmt.Sscanf(v, "%d", &n)
		return uint(n), nil
	default:
		return 0, fmt.Errorf("invalid user ID type: %T", v)
	}
}
