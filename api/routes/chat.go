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

func GetConversations(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDStr := fmt.Sprintf("%v", userID)

	var threads []MastraThread
	db.Where("\"resourceId\" = ?", userIDStr).Order("\"updatedAt\" DESC").Find(&threads)

	type ConvResp struct {
		ID        string         `json:"id"`
		Title     string         `json:"title"`
		CreatedAt time.Time      `json:"createdAt"`
		Metadata  map[string]any `json:"metadata,omitempty"`
	}
	res := make([]ConvResp, len(threads))
	for i, t := range threads {
		cr := ConvResp{ID: t.ID, Title: t.Title, CreatedAt: t.CreatedAt}
		if len(t.Metadata) > 0 {
			var md map[string]any
			if json.Unmarshal(t.Metadata, &md) == nil {
				cr.Metadata = md
			}
		}
		res[i] = cr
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
		if err := db.Where("id = ? AND \"resourceId\" = ?", threadID, userIDStr).First(&thread).Error; err != nil {
			c.JSON(404, gin.H{"error": "Thread not found"})
			return
		}
	} else {
		if err := db.Where("\"resourceId\" = ?", userIDStr).Order("\"updatedAt\" DESC").First(&thread).Error; err != nil {
			c.JSON(200, gin.H{"messages": []MastraMessage{}, "threadId": ""})
			return
		}
	}

	var msgs []MastraMessage
	db.Where("thread_id = ?", thread.ID).Order("\"createdAt\" ASC").Find(&msgs)

	type Product struct {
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

	type MessageResp struct {
		ID              string    `json:"id"`
		Role            string    `json:"role"`
		Content         string    `json:"content"`
		Products        []Product `json:"products,omitempty"`
		SharedProduct   any       `json:"sharedProduct,omitempty"`
		Images          []string  `json:"images,omitempty"`
		SharedProductId *string   `json:"sharedProductId,omitempty"`
		DeepSearchID    string    `json:"deepSearchId,omitempty"`
		CreatedAt       time.Time `json:"createdAt"`
	}

	var resp []MessageResp
	dsIndex := make(map[string]int)

	for _, m := range msgs {
		text := ""
		var products []Product
		var images []string
		var sharedProduct any
		var sharedProductId *string
		var deepSearchId string
		seenProducts := make(map[string]bool)

		var contentData map[string]any
		if err := json.Unmarshal([]byte(m.Content), &contentData); err == nil {
			if parts, ok := contentData["parts"].([]any); ok {
				for _, part := range parts {
					if partMap, ok := part.(map[string]any); ok {
						if partMap["type"] == "text" {
							if t, ok := partMap["text"].(string); ok {
								text += t
							}
						}
						if partMap["type"] == "image" {
							if imgData, ok := partMap["image"].(string); ok {
								images = append(images, imgData)
							} else if imgData, ok := partMap["image"].(map[string]any); ok {
								if url, ok := imgData["url"].(string); ok {
									images = append(images, url)
								}
							} else if url, ok := partMap["url"].(string); ok {
								images = append(images, url)
							}
						}
						if partMap["type"] == "tool-invocation" {
							if inv, ok := partMap["toolInvocation"].(map[string]any); ok {
								toolName := ""
								if tn, ok := inv["toolName"].(string); ok {
									toolName = tn
								}
								if toolName == "searchTool" && inv["result"] != nil {
									if resultArr, ok := inv["result"].([]any); ok {
										for _, r := range resultArr {
											if rMap, ok := r.(map[string]any); ok {
												prod := Product{}
												if id, ok := rMap["id"].(float64); ok {
													prod.ID = fmt.Sprintf("%.0f", id)
												} else if id, ok := rMap["id"].(string); ok {
													prod.ID = id
												}
												if prod.ID != "" && !seenProducts[prod.ID] {
													if title, ok := rMap["title"].(string); ok {
														prod.Title = title
													}
													if url, ok := rMap["url"].(string); ok {
														prod.URL = url
													}
													if brand, ok := rMap["brand"].(string); ok {
														prod.Brand = brand
													}
													if price, ok := rMap["price"].(float64); ok {
														prod.Price = price
													}
													if currency, ok := rMap["currency"].(string); ok {
														prod.Currency = currency
													}
													if category, ok := rMap["category"].(string); ok {
														prod.Category = category
													}
													if color, ok := rMap["color"].(string); ok {
														prod.Color = color
													}
													if fabric, ok := rMap["fabric"].(string); ok {
														prod.Fabric = fabric
													}
													if fit, ok := rMap["fit"].(string); ok {
														prod.Fit = fit
													}
													if imagesArr, ok := rMap["images"].([]any); ok {
														for _, img := range imagesArr {
															if imgStr, ok := img.(string); ok {
																prod.Images = append(prod.Images, util.ProxyImageURL(imgStr))
															}
														}
													}
													products = append(products, prod)
													seenProducts[prod.ID] = true
												}
											}
										}
									}
								}
							}
						}
					}
				}
			}
			if metadata, ok := contentData["metadata"].(map[string]any); ok {
				if sp, ok := metadata["sharedProduct"]; ok {
					sharedProduct = sp
				}
				if spid, ok := metadata["sharedProductId"]; ok {
					if id, ok := spid.(string); ok {
						sharedProductId = &id
					} else if id, ok := spid.(float64); ok {
						s := fmt.Sprintf("%.0f", id)
						sharedProductId = &s
					}
				}
				if dsId, ok := metadata["deepSearchId"].(string); ok {
					deepSearchId = dsId
				}

				var rawProducts []any
				if p, ok := metadata["products"].([]any); ok {
					rawProducts = p
				} else if p, ok := metadata["recommendations"].([]any); ok {
					rawProducts = p
				}
				for _, r := range rawProducts {
					if rMap, ok := r.(map[string]any); ok {
						prod := Product{}
						if id, ok := rMap["id"].(float64); ok {
							prod.ID = fmt.Sprintf("%.0f", id)
						} else if id, ok := rMap["id"].(string); ok {
							prod.ID = id
						}
						if prod.ID != "" && !seenProducts[prod.ID] {
							if title, ok := rMap["title"].(string); ok {
								prod.Title = title
							}
							if url, ok := rMap["url"].(string); ok {
								prod.URL = url
							}
							if brand, ok := rMap["brand"].(string); ok {
								prod.Brand = brand
							}
							if price, ok := rMap["price"].(float64); ok {
								prod.Price = price
							}
							if currency, ok := rMap["currency"].(string); ok {
								prod.Currency = currency
							}
							if category, ok := rMap["category"].(string); ok {
								prod.Category = category
							}
							if color, ok := rMap["color"].(string); ok {
								prod.Color = color
							}
							if fabric, ok := rMap["fabric"].(string); ok {
								prod.Fabric = fabric
							}
							if fit, ok := rMap["fit"].(string); ok {
								prod.Fit = fit
							}
							if imagesArr, ok := rMap["images"].([]any); ok {
								for _, img := range imagesArr {
									if imgStr, ok := img.(string); ok {
										prod.Images = append(prod.Images, util.ProxyImageURL(imgStr))
									}
								}
							}
							products = append(products, prod)
							seenProducts[prod.ID] = true
						}
					}
				}
			}
			if content, ok := contentData["content"].(string); ok && text == "" {
				text = content
			}
		} else {
			text = m.Content
		}

		msg := MessageResp{
			ID:              m.ID,
			Role:            m.Role,
			Content:         text,
			Products:        products,
			Images:          images,
			SharedProduct:   sharedProduct,
			SharedProductId: sharedProductId,
			DeepSearchID:    deepSearchId,
			CreatedAt:       m.CreatedAt,
		}

		if deepSearchId != "" && msg.Role == "assistant" {
			if idx, exists := dsIndex[deepSearchId]; exists {
				resp[idx] = msg
				continue
			} else {
				dsIndex[deepSearchId] = len(resp)
			}
		}

		resp = append(resp, msg)
	}

	userIDUint, _ := convertUserID(userID)
	lim := util.NewFeatureLimiter(db)
	remaining, _, _ := lim.GetRemainingUsage(userIDUint, "chat")

	c.JSON(200, gin.H{
		"messages":  resp,
		"threadId":  thread.ID,
		"remaining": remaining,
	})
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

	db.Where("thread_id = ? AND thread_id IN (SELECT id FROM mastra_threads WHERE \"resourceId\" = ?)", threadID, userIDStr).Delete(&MastraMessage{})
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

	if err := tx.Where("id = ? AND \"resourceId\" = ?", threadID, userIDStr).Delete(&MastraThread{}).Error; err != nil {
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

	limiter := util.NewFeatureLimiter(db)
	usageResult, err := limiter.CheckAndIncrement(userIDUint, "chat")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to check usage limit"})
		return
	}
	if !usageResult.Allowed {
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

	requestContext := map[string]any{
		"userId": userIDStr,
	}
	if user.ID != 0 {
		requestContext["userName"] = user.Name
		if user.Age > 0 {
			requestContext["userAge"] = user.Age
		}
		if user.Gender != "" {
			requestContext["userGender"] = util.DenormalizeGender(user.Gender)
		}
		if user.Region != "" {
			requestContext["userCurrency"] = user.Region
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

				if productMap, ok := req.SharedProduct.(map[string]any); ok {
					if id, ok := productMap["id"].(float64); ok {
						metadata["sharedProductId"] = fmt.Sprintf("%.0f", id)
					} else if id, ok := productMap["id"].(int); ok {
						metadata["sharedProductId"] = fmt.Sprintf("%d", id)
					} else if id, ok := productMap["id"].(string); ok {
						metadata["sharedProductId"] = id
					}
				}

				req.Messages[lastIdx]["metadata"] = metadata
			}
		}
	}

	threadID := req.ThreadID
	if threadID == "" {
		threadID = uuid.NewString()
	}

	// Transform messages for multi-modal support (vision)
	transformedMessages := make([]map[string]any, len(req.Messages))
	for i, m := range req.Messages {
		transformedMsg := make(map[string]any)
		maps.Copy(transformedMsg, m)

		if images, ok := m["images"].([]any); ok && len(images) > 0 {
			contentParts := []map[string]any{}

			// Add text part if content exists
			if content, ok := m["content"].(string); ok && content != "" {
				contentParts = append(contentParts, map[string]any{
					"type": "text",
					"text": content,
				})
			}

			// Add image parts
			for _, img := range images {
				if imgStr, ok := img.(string); ok {
					contentParts = append(contentParts, map[string]any{
						"type":  "image",
						"image": imgStr,
					})
				}
			}

			if len(contentParts) > 0 {
				transformedMsg["content"] = contentParts
			}
		}
		transformedMessages[i] = transformedMsg
	}

	agentReqBody := map[string]any{
		"messages": transformedMessages,
		"memory": map[string]any{
			"resource": userIDStr,
			"thread":   threadID,
		},
		"requestContext": requestContext,
	}

	jsonData, _ := json.Marshal(agentReqBody)

	agentEndpoint := fmt.Sprintf("%s/api/agents/tokio-agent/stream", config.Get().AgentURL)
	proxyReq, err := http.NewRequest("POST", agentEndpoint, bytes.NewBuffer(jsonData))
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

	fmt.Fprintf(c.Writer, "event: remaining\ndata: %d\n\n", usageResult.Remaining)
	c.Writer.Flush()

	flusher, ok := c.Writer.(http.Flusher)
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Streaming not supported"})
		return
	}

	reader := bufio.NewReader(resp.Body)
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
