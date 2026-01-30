package tests

import (
	"api/models"
	"api/routes"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
)

func setupChatRouter() *gin.Engine {
	r := gin.New()
	r.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		// Mock authenticated user ID 1
		c.Set("uid", uint(1))
		c.Next()
	})

	chat := r.Group("/chat")
	{
		chat.GET("/conversations", routes.GetConversations)
		chat.GET("/history", routes.GetChatHistory)
		chat.DELETE("/conversations/:id", routes.DeleteConversation)
		chat.POST("", routes.Chat)
		chat.DELETE("/history", routes.ClearChatHistory)
	}

	return r
}

func TestGetConversations(t *testing.T) {
	clearUsers() // Clears DB effectively since we drop tables or delete all. 
    // Actually clearUsers just deletes users. We need to clear conversations too.
    testDB.Exec("DELETE FROM conversations")
    testDB.Exec("DELETE FROM messages")
    
	user := createTestUser("chatuser@example.com", "password123")
	// Update user ID to 1 to match our mock middleware if needed, 
    // but createTestUser lets DB assign ID. 
    // We should update the middleware in setupChatRouter to use the user.ID
    
    // Better: Helper function that takes uid
    router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.GET("/conversations", routes.GetConversations)


	// Create dummy conversations
	testDB.Create(&models.Conversation{UserID: user.ID, Title: "Conv 1"})
	testDB.Create(&models.Conversation{UserID: user.ID, Title: "Conv 2"})

	req := httptest.NewRequest(http.MethodGet, "/chat/conversations", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp []map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	assert.Len(t, resp, 2)
}

func TestGetChatHistory(t *testing.T) {
    testDB.Exec("DELETE FROM conversations")
    testDB.Exec("DELETE FROM messages")
    
	user := createTestUser("historyuser@example.com", "password123")
    
    router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.GET("/history", routes.GetChatHistory)

	conv := models.Conversation{UserID: user.ID, Title: "History Conv"}
	testDB.Create(&conv)

	msg1 := models.Message{ConversationID: conv.ID, Role: "user", Content: "Hello"}
	msg2 := models.Message{ConversationID: conv.ID, Role: "assistant", Content: "Hi there"}
	testDB.Create(&msg1)
	testDB.Create(&msg2)

	// Test get by ID
	req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/chat/history?id=%d", conv.ID), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	
    messages := resp["messages"].([]any)
    assert.Len(t, messages, 2)
    assert.Equal(t, float64(conv.ID), resp["conversationId"])
}

func TestDeleteConversation(t *testing.T) {
    testDB.Exec("DELETE FROM conversations")
    testDB.Exec("DELETE FROM messages")

	user := createTestUser("deleteuser@example.com", "password123")

    router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.DELETE("/conversations/:id", routes.DeleteConversation)

	conv := models.Conversation{UserID: user.ID, Title: "Delete Me"}
	testDB.Create(&conv)
    testDB.Create(&models.Message{ConversationID: conv.ID, Role: "user", Content: "bye"})

	req := httptest.NewRequest(http.MethodDelete, fmt.Sprintf("/chat/conversations/%d", conv.ID), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var checkConv models.Conversation
	result := testDB.First(&checkConv, conv.ID)
	assert.Error(t, result.Error) // Should not be found (or soft deleted if paranoid, but GORM Delete deletes records unless DeletedAt is set, checked User model has gorm.Model so soft delete is likely active. But 'Find' should verify soft delete logic usually filters them out)
    // Actually, gorm.Model implies Soft Delete. So we check if Unscoped().Find finds it.
    // routes.DeleteConversation does a Delete. If it's soft delete, First() without Unscoped() should fail or return error record not found.
    // Let's verify routes logic. It uses Delete().
}

func TestChatEndpoint(t *testing.T) {
    testDB.Exec("DELETE FROM conversations")
    testDB.Exec("DELETE FROM messages")
    testDB.Exec("DELETE FROM rate_limits")

	user := createTestUser("chatagent@example.com", "password123")

    // Mock Agent Server
    agentServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        // Mock streaming response
        w.Header().Set("Content-Type", "text/event-stream")
        
        // Send a text delta
        data1 := `{"type": "text-delta", "payload": {"text": "Hello "}}`
        fmt.Fprintf(w, "data: %s\n\n", data1)
        w.(http.Flusher).Flush()
        
        // Send another text delta
        data2 := `{"type": "text-delta", "payload": {"text": "World"}}`
        fmt.Fprintf(w, "data: %s\n\n", data2)
        w.(http.Flusher).Flush()

        // Send done
        fmt.Fprintf(w, "data: [DONE]\n\n")
        w.(http.Flusher).Flush()
    }))
    defer agentServer.Close()

    // Set ENV to point to mock server
    os.Setenv("AGENT_URL", agentServer.URL)
    defer os.Unsetenv("AGENT_URL")

    router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.POST("", routes.Chat)

	body := map[string]any{
		"messages": []map[string]string{
            {"role": "user", "content": "Hi"},
        },
	}
	jsonBody, _ := json.Marshal(body)

	req := httptest.NewRequest(http.MethodPost, "/chat", bytes.NewBuffer(jsonBody))
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

    if w.Code != http.StatusOK {
        t.Logf("Response Body: %s", w.Body.String())
    }

	assert.Equal(t, http.StatusOK, w.Code)
    
    // Check if conversation was created
    var conv models.Conversation
    testDB.Where("user_id = ?", user.ID).First(&conv)
    assert.NotZero(t, conv.ID)
    assert.Equal(t, "Hi", conv.Title) // Code sets title to last user msg

    // Check if messages were stored
    var msgs []models.Message
    testDB.Where("conversation_id = ?", conv.ID).Find(&msgs)
    assert.Equal(t, 2, len(msgs)) // User msg + Assistant msg
    assert.Equal(t, "Hi", msgs[0].Content)
    assert.Equal(t, "Hello World", msgs[1].Content)
}

func TestChatRateLimit(t *testing.T) {
    testDB.Exec("DELETE FROM conversations")
    testDB.Exec("DELETE FROM rate_limits")

    user := createTestUser("ratelimit@example.com", "password123")
    
    // Create rate limit entry with 50 count
    testDB.Create(&models.RateLimit{UserID: user.ID, Count: 50, ResetDate: time.Now().Add(1 * time.Hour)})

    router := gin.New()
	router.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Set("uid", user.ID)
		c.Next()
	})
	chat := router.Group("/chat")
	chat.POST("", routes.Chat)

    body := map[string]any{
		"messages": []map[string]string{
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
