package tests

import (
	"api/config"
	"api/models"
	"api/routes"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
)

func TestGetConversations(t *testing.T) {
	clearUsers()
	testDB.Exec("DELETE FROM mastra_threads")
	testDB.Exec("DELETE FROM mastra_messages")

	user := createTestUser("chatuser@example.com", "password123")
	userIDStr := fmt.Sprintf("%d", user.ID)

	router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.GET("/conversations", routes.GetConversations)

	testDB.Create(&routes.MastraThread{ID: "thread-1", ResourceID: userIDStr, Title: "Conv 1", UpdatedAt: time.Now()})
	testDB.Create(&routes.MastraThread{ID: "thread-2", ResourceID: userIDStr, Title: "Conv 2", UpdatedAt: time.Now().Add(time.Minute)})

	req := httptest.NewRequest(http.MethodGet, "/chat/conversations", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp []map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.Len(t, resp, 2)
}

func TestGetChatHistory(t *testing.T) {
	testDB.Exec("DELETE FROM mastra_threads")
	testDB.Exec("DELETE FROM mastra_messages")

	user := createTestUser("historyuser@example.com", "password123")
	userIDStr := fmt.Sprintf("%d", user.ID)

	router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.GET("/history", routes.GetChatHistory)

	conv := routes.MastraThread{ID: "thread-history", ResourceID: userIDStr, Title: "History Conv", UpdatedAt: time.Now()}
	testDB.Create(&conv)

	content1, _ := json.Marshal([]map[string]any{{"type": "text", "text": "Hello"}})
	content2, _ := json.Marshal([]map[string]any{{"type": "text", "text": "Hi there"}})

	msg1 := routes.MastraMessage{ID: "msg-1", ThreadID: conv.ID, Role: "user", Content: string(content1), CreatedAt: time.Now()}
	msg2 := routes.MastraMessage{ID: "msg-2", ThreadID: conv.ID, Role: "assistant", Content: string(content2), CreatedAt: time.Now().Add(time.Second)}
	testDB.Create(&msg1)
	testDB.Create(&msg2)

	req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/chat/history?id=%s", conv.ID), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)

	messages := resp["messages"].([]any)
	assert.Len(t, messages, 2)
	assert.Equal(t, conv.ID, resp["threadId"])
}

func TestDeleteConversation(t *testing.T) {
	testDB.Exec("DELETE FROM mastra_threads")
	testDB.Exec("DELETE FROM mastra_messages")

	user := createTestUser("deleteuser@example.com", "password123")
	userIDStr := fmt.Sprintf("%d", user.ID)

	router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.DELETE("/conversations/:id", routes.DeleteConversation)

	conv := routes.MastraThread{ID: "delete-me", ResourceID: userIDStr, Title: "Delete Me"}
	testDB.Create(&conv)
	content, _ := json.Marshal([]map[string]any{{"type": "text", "text": "bye"}})
	testDB.Create(&routes.MastraMessage{ID: "msg-bye", ThreadID: conv.ID, Role: "user", Content: string(content)})

	req := httptest.NewRequest(http.MethodDelete, fmt.Sprintf("/chat/conversations/%s", conv.ID), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var checkConv routes.MastraThread
	result := testDB.First(&checkConv, "id = ?", conv.ID)
	assert.Error(t, result.Error)
}

func TestChatEndpoint(t *testing.T) {
	testDB.Exec("DELETE FROM mastra_threads")
	testDB.Exec("DELETE FROM mastra_messages")
	testDB.Exec("DELETE FROM rate_limits")

	user := createTestUser("chatagent@example.com", "password123")

	agentServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		data1 := `{"type": "text-delta", "payload": {"text": "Hello "}}`
		fmt.Fprintf(w, "data: %s\n\n", data1)
		w.(http.Flusher).Flush()

		data2 := `{"type": "text-delta", "payload": {"text": "World"}}`
		fmt.Fprintf(w, "data: %s\n\n", data2)
		w.(http.Flusher).Flush()
		fmt.Fprintf(w, "data: [DONE]\n\n")
		w.(http.Flusher).Flush()
	}))
	defer agentServer.Close()

	originalURL := config.Get().AgentURL
	config.SetAgentURL(agentServer.URL)
	defer func() { config.SetAgentURL(originalURL) }()

	router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.POST("", routes.Chat)

	body := map[string]any{
		"messages": []map[string]any{
			{"role": "user", "content": "Hi"},
		},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/chat", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)
	assert.Contains(t, w.Body.String(), "Hello ")
	assert.Contains(t, w.Body.String(), "World")
}

func TestChatRateLimit(t *testing.T) {
	testDB.Exec("DELETE FROM mastra_threads")
	testDB.Exec("DELETE FROM user_feature_usages")
	testDB.Exec("DELETE FROM plan_feature_limits")
	testDB.Exec("DELETE FROM features")

	user := createTestUser("ratelimit@example.com", "password123")

	feature := models.Feature{Key: "chat", Name: "Chat", ResetInterval: "daily", Active: true}
	testDB.Create(&feature)

	plan := models.SubscriptionPlan{Name: "Free", Price: 0, Currency: "USD", Interval: "monthly", IsDefault: true, Active: true}
	testDB.Create(&plan)

	testDB.Create(&models.PlanFeatureLimit{PlanID: plan.ID, FeatureID: feature.ID, Limit: 1})
	testDB.Create(&models.UserFeatureUsage{UserID: user.ID, FeatureID: feature.ID, Count: 1, ResetAt: time.Now().Add(1 * time.Hour)})

	router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.POST("", routes.Chat)

	body := map[string]any{
		"messages": []map[string]any{
			{"role": "user", "content": "Hi"},
		},
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/chat", bytes.NewBuffer(jsonBody))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusTooManyRequests, w.Code)
}
