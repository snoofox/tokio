package routes

import (
	"api/config"
	"api/models"
	"api/util"
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"maps"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type MastraThread struct {
	ID         string    `json:"id" gorm:"primaryKey;column:id"`
	ResourceID string    `json:"resourceId" gorm:"column:resourceId"`
	Title      string    `json:"title" gorm:"column:title"`
	CreatedAt  time.Time `json:"createdAt" gorm:"column:createdAt"`
	UpdatedAt  time.Time `json:"updatedAt" gorm:"column:updatedAt"`
	Metadata   []byte    `json:"metadata" gorm:"type:jsonb;column:metadata"`
}

func (MastraThread) TableName() string { return "mastra_threads" }

type MastraMessage struct {
	ID        string    `json:"id" gorm:"primaryKey;column:id"`
	ThreadID  string    `json:"threadId" gorm:"column:thread_id"`
	Role      string    `json:"role" gorm:"column:role"`
	Content   string    `json:"content" gorm:"column:content"`
	Type      string    `json:"type" gorm:"column:type"`
	CreatedAt time.Time `json:"createdAt" gorm:"column:createdAt"`
}

func (MastraMessage) TableName() string { return "mastra_messages" }

type chatProduct struct {
	ID       string   `json:"id"`
	URL      string   `json:"url"`
	Title    string   `json:"title"`
	Brand    string   `json:"brand"`
	Price    float64  `json:"price"`
	Currency string   `json:"currency"`
	Category string   `json:"category"`
	Color    string   `json:"color"`
	Fabric   string   `json:"fabric"`
	Fit      string   `json:"fit"`
	Images   []string `json:"images"`
}

type contentBlock struct {
	Type     string        `json:"type"`
	Text     string        `json:"text,omitempty"`
	URL      string        `json:"url,omitempty"`
	Products []chatProduct `json:"products,omitempty"`
	Source   string        `json:"source,omitempty"`
	RunID    string        `json:"runId,omitempty"`
	Stage    string        `json:"stage,omitempty"`
	Round    int           `json:"round,omitempty"`
	Product  any           `json:"product,omitempty"`
}

type messageResp struct {
	ID        string         `json:"id"`
	Role      string         `json:"role"`
	Content   []contentBlock `json:"content"`
	CreatedAt time.Time      `json:"createdAt"`
}

func buildContentBlocks(m MastraMessage) []contentBlock {
	var contentData map[string]any
	if err := json.Unmarshal([]byte(m.Content), &contentData); err != nil {
		return []contentBlock{{Type: "text", Text: m.Content}}
	}

	var blocks []contentBlock
	seen := make(map[string]bool)

	if parts, ok := contentData["parts"].([]any); ok {
		for _, part := range parts {
			partMap, ok := part.(map[string]any)
			if !ok {
				continue
			}
			blocks = append(blocks, parsePart(partMap, seen)...)
		}
	}

	metadata, _ := contentData["metadata"].(map[string]any)
	if metadata != nil {
		blocks = append(blocks, parseMetadata(metadata, seen)...)
	}

	if len(blocks) == 0 {
		if text, ok := contentData["content"].(string); ok && text != "" {
			return []contentBlock{{Type: "text", Text: text}}
		}
		return []contentBlock{{Type: "text", Text: m.Content}}
	}

	return blocks
}

func parsePart(partMap map[string]any, seen map[string]bool) []contentBlock {
	var blocks []contentBlock
	switch partMap["type"] {
	case "text":
		if t, ok := partMap["text"].(string); ok {
			blocks = append(blocks, contentBlock{Type: "text", Text: t})
		}
	case "image":
		url := getImageUrl(partMap)
		if url != "" {
			blocks = append(blocks, contentBlock{Type: "image", URL: url})
		}
	case "tool-invocation":
		if prods := parseToolInvocation(partMap, seen); len(prods) > 0 {
			blocks = append(blocks, contentBlock{Type: "product_list", Source: "search", Products: prods})
		}
	}
	return blocks
}

func getImageUrl(partMap map[string]any) string {
	if s, ok := partMap["image"].(string); ok {
		return s
	}
	if imgMap, ok := partMap["image"].(map[string]any); ok {
		url, _ := imgMap["url"].(string)
		return url
	}
	if s, ok := partMap["url"].(string); ok {
		return s
	}
	return ""
}

func parseToolInvocation(partMap map[string]any, seen map[string]bool) []chatProduct {
	inv, ok := partMap["toolInvocation"].(map[string]any)
	if !ok || inv["toolName"] != "searchTool" {
		return nil
	}
	resultArr, ok := inv["result"].([]any)
	if !ok {
		return nil
	}
	var prods []chatProduct
	for _, r := range resultArr {
		if rMap, ok := r.(map[string]any); ok {
			if prod, ok := parseProduct(rMap); ok && !seen[prod.ID] {
				prods = append(prods, prod)
				seen[prod.ID] = true
			}
		}
	}
	return prods
}

func parseMetadata(metadata map[string]any, seen map[string]bool) []contentBlock {
	var blocks []contentBlock
	if sp, ok := metadata["sharedProduct"]; ok {
		blocks = append(blocks, contentBlock{Type: "shared_product", Product: sp})
	}

	dsID, _ := metadata["deepSearchId"].(string)
	if dsID == "" {
		return blocks
	}

	stage := getDeepSearchStage(metadata)
	prods := getDeepSearchProducts(metadata, seen)

	round := 0
	if r, ok := metadata["round"].(float64); ok {
		round = int(r)
	}

	blocks = append(blocks, contentBlock{
		Type:     "deep_search",
		RunID:    dsID,
		Stage:    stage,
		Round:    round,
		Products: prods,
	})
	return blocks
}

func getDeepSearchStage(metadata map[string]any) string {
	phase, _ := metadata["phase"].(string)
	switch phase {
	case "pick":
		return "pick"
	case "attribute":
		return "attribute"
	default:
		if _, hasRec := metadata["recommendations"]; hasRec {
			return "similar"
		}
	}
	return ""
}

func getDeepSearchProducts(metadata map[string]any, seen map[string]bool) []chatProduct {
	var rawProducts []any
	if p, ok := metadata["products"].([]any); ok {
		rawProducts = p
	} else if p, ok := metadata["recommendations"].([]any); ok {
		rawProducts = p
	}

	var prods []chatProduct
	for _, r := range rawProducts {
		if rMap, ok := r.(map[string]any); ok {
			if prod, ok := parseProduct(rMap); ok && !seen[prod.ID] {
				prods = append(prods, prod)
				seen[prod.ID] = true
			}
		}
	}
	return prods
}

func parseProduct(rMap map[string]any) (chatProduct, bool) {
	prod := chatProduct{}
	if id, ok := rMap["id"].(float64); ok {
		prod.ID = fmt.Sprintf("%.0f", id)
	} else if id, ok := rMap["id"].(string); ok {
		prod.ID = id
	}
	if prod.ID == "" {
		return prod, false
	}
	strField := func(key string) string {
		s, _ := rMap[key].(string)
		return s
	}
	prod.Title = strField("title")
	prod.URL = strField("url")
	prod.Brand = strField("brand")
	prod.Currency = strField("currency")
	prod.Category = strField("category")
	prod.Color = strField("color")
	prod.Fabric = strField("fabric")
	prod.Fit = strField("fit")
	if price, ok := rMap["price"].(float64); ok {
		prod.Price = price
	}
	if imgs, ok := rMap["images"].([]any); ok {
		for _, img := range imgs {
			if s, ok := img.(string); ok {
				prod.Images = append(prod.Images, util.ProxyImageURL(s))
			}
		}
	}
	return prod, true
}

func GetConversations(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	var threads []MastraThread
	if err := db.Where("\"resourceId\" = ?", fmt.Sprintf("%v", userID)).Order("\"updatedAt\" DESC").Find(&threads).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch conversations"})
		return
	}

	type convResp struct {
		ID        string         `json:"id"`
		Title     string         `json:"title"`
		CreatedAt time.Time      `json:"createdAt"`
		Metadata  map[string]any `json:"metadata,omitempty"`
	}
	res := make([]convResp, len(threads))
	for i, t := range threads {
		cr := convResp{ID: t.ID, Title: t.Title, CreatedAt: t.CreatedAt}
		if len(t.Metadata) > 0 {
			var md map[string]any
			if json.Unmarshal(t.Metadata, &md) == nil {
				cr.Metadata = md
			}
		}
		res[i] = cr
	}
	c.JSON(http.StatusOK, res)
}

func GetChatHistory(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDStr := fmt.Sprintf("%v", userID)
	threadID := c.Query("id")

	var thread MastraThread
	if threadID != "" {
		if err := db.Where("id = ? AND \"resourceId\" = ?", threadID, userIDStr).First(&thread).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "Thread not found"})
			return
		}
	} else {
		if err := db.Where("\"resourceId\" = ?", userIDStr).Order("\"updatedAt\" DESC").First(&thread).Error; err != nil {
			c.JSON(http.StatusOK, gin.H{"messages": []MastraMessage{}, "threadId": ""})
			return
		}
	}

	var msgs []MastraMessage
	db.Where("thread_id = ?", thread.ID).Order("\"createdAt\" ASC").Find(&msgs)

	var resp []messageResp
	dsIndex := make(map[string]int)

	for _, m := range msgs {
		blocks := buildContentBlocks(m)
		msg := messageResp{ID: m.ID, Role: m.Role, Content: blocks, CreatedAt: m.CreatedAt}

		if m.Role == "assistant" {
			for _, b := range blocks {
				if b.Type == "deep_search" && b.RunID != "" {
					if idx, exists := dsIndex[b.RunID]; exists {
						resp[idx] = msg
						goto next
					}
					dsIndex[b.RunID] = len(resp)
					break
				}
			}
		}

		resp = append(resp, msg)
	next:
	}

	userIDUint, _ := util.ConvertUserID(userID)
	lim := util.NewFeatureLimiter(db)
	remaining, _, _ := lim.GetRemainingUsage(userIDUint, "chat")

	c.JSON(http.StatusOK, gin.H{
		"messages":  resp,
		"threadId":  thread.ID,
		"remaining": remaining,
	})
}

func ClearChatHistory(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	threadID := c.Query("id")
	if threadID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id required"})
		return
	}

	userIDStr := fmt.Sprintf("%v", userID)
	db.Where("thread_id = ? AND thread_id IN (SELECT id FROM mastra_threads WHERE \"resourceId\" = ?)", threadID, userIDStr).Delete(&MastraMessage{})
	c.JSON(http.StatusOK, gin.H{"message": "Chat history cleared"})
}

func DeleteConversation(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	threadID := c.Param("id")
	userIDStr := fmt.Sprintf("%v", userID)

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

	if err := tx.Where("id = ? AND \"resourceId\" = ?", threadID, userIDStr).Delete(&MastraThread{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete thread"})
		return
	}

	tx.Commit()
	c.JSON(http.StatusOK, gin.H{"message": "Conversation deleted successfully"})
}

func Chat(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := util.ConvertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}
	userIDStr := fmt.Sprintf("%d", userIDUint)

	limiter := util.NewFeatureLimiter(db)
	usage, err := limiter.CheckAndIncrement(userIDUint, "chat")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to check usage limit"})
		return
	}
	if !usage.Allowed {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "Daily chat limit exceeded", "remaining": 0})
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

	reqCtx := map[string]any{"userId": userIDStr}
	if user.ID != 0 {
		reqCtx["userName"] = user.Name
		if user.Age > 0 {
			reqCtx["userAge"] = user.Age
		}
		if user.Gender != "" {
			reqCtx["userGender"] = util.DenormalizeGender(user.Gender)
		}
		if user.Region != "" {
			reqCtx["userCurrency"] = user.Region
		}
	}

	if req.SharedProduct != nil {
		reqCtx["sharedProduct"] = req.SharedProduct
		// Attach shared product metadata to the last user message so it's persisted
		lastIdx := len(req.Messages) - 1
		if role, ok := req.Messages[lastIdx]["role"].(string); ok && role == "user" {
			meta := map[string]any{"sharedProduct": req.SharedProduct}
			if pm, ok := req.SharedProduct.(map[string]any); ok {
				if id, ok := pm["id"].(float64); ok {
					meta["sharedProductId"] = fmt.Sprintf("%.0f", id)
				} else if id, ok := pm["id"].(int); ok {
					meta["sharedProductId"] = fmt.Sprintf("%d", id)
				} else if id, ok := pm["id"].(string); ok {
					meta["sharedProductId"] = id
				}
			}
			req.Messages[lastIdx]["metadata"] = meta
		}
	}

	threadID := req.ThreadID
	if threadID == "" {
		threadID = uuid.NewString()
	}

	transformed := make([]map[string]any, len(req.Messages))
	for i, m := range req.Messages {
		msg := make(map[string]any)
		maps.Copy(msg, m)
		if images, ok := m["images"].([]any); ok && len(images) > 0 {
			var parts []map[string]any
			if content, ok := m["content"].(string); ok && content != "" {
				parts = append(parts, map[string]any{"type": "text", "text": content})
			}
			for _, img := range images {
				if s, ok := img.(string); ok {
					parts = append(parts, map[string]any{"type": "image", "image": s})
				}
			}
			if len(parts) > 0 {
				msg["content"] = parts
			}
		}
		transformed[i] = msg
	}

	jsonData, _ := json.Marshal(map[string]any{
		"messages":       transformed,
		"memory":         map[string]any{"resource": userIDStr, "thread": threadID},
		"requestContext": reqCtx,
	})

	agentURL := fmt.Sprintf("%s/api/agents/tokio-agent/stream", config.Get().AgentURL)
	proxyReq, err := http.NewRequest("POST", agentURL, bytes.NewBuffer(jsonData))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create proxy request"})
		return
	}
	proxyReq.Header.Set("Content-Type", "application/json")

	agentResp, err := (&http.Client{}).Do(proxyReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to contact agent"})
		return
	}
	defer agentResp.Body.Close()

	if agentResp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(agentResp.Body)
		fmt.Printf("Agent error body: %s\n", string(body))
		c.JSON(agentResp.StatusCode, gin.H{"error": "Agent returned error", "details": string(body)})
		return
	}

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	fmt.Fprintf(c.Writer, "event: remaining\ndata: %d\n\n", usage.Remaining)
	c.Writer.Flush()

	flusher, ok := c.Writer.(http.Flusher)
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Streaming not supported"})
		return
	}

	reader := bufio.NewReader(agentResp.Body)
	for {
		line, err := reader.ReadString('\n')
		if len(line) > 0 {
			fmt.Fprint(c.Writer, line)
			flusher.Flush()
		}
		if err != nil {
			break
		}
	}
}
