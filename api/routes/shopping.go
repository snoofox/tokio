package routes

import (
	"api/config"
	"api/util"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

type ShoppingWorkflowInput struct {
	UserPrompt string   `json:"userPrompt"`
	Currency   string   `json:"currency"`
	Gender     string   `json:"gender"`
	MinPrice   *float64 `json:"minPrice,omitempty"`
	MaxPrice   *float64 `json:"maxPrice,omitempty"`
}

type StartWorkflowRequest struct {
	ThreadID  string                `json:"threadId"`
	InputData ShoppingWorkflowInput `json:"inputData"`
}

type ResumeWorkflowRequest struct {
	RunID      string         `json:"runId"`
	ThreadID   string         `json:"threadId"`
	ResumeData map[string]any `json:"resumeData"`
}

func mastraClient(timeout time.Duration) *http.Client {
	return &http.Client{Timeout: timeout}
}

func StartShoppingWorkflow(c *gin.Context) {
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
	limiter := util.NewFeatureLimiter(db)
	usage, err := limiter.CheckAndIncrement(userIDUint, "deep_search")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to check usage limit"})
		return
	}
	if !usage.Allowed {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "Daily deep search limit exceeded", "remaining": 0})
		return
	}

	var req StartWorkflowRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	if req.InputData.UserPrompt == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "userPrompt required"})
		return
	}
	if req.InputData.Currency == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "currency required"})
		return
	}
	if req.InputData.Gender == "" {
		req.InputData.Gender = "unisex"
	}

	userIDStr := fmt.Sprintf("%d", userIDUint)

	inputData := map[string]any{
		"userPrompt": req.InputData.UserPrompt,
		"currency":   req.InputData.Currency,
		"gender":     util.NormalizeGender(req.InputData.Gender),
	}
	if req.InputData.MinPrice != nil {
		inputData["minPrice"] = *req.InputData.MinPrice
	}
	if req.InputData.MaxPrice != nil {
		inputData["maxPrice"] = *req.InputData.MaxPrice
	}

	agentEndpoint := fmt.Sprintf("%s/api/workflow/deep-search", config.Get().AgentURL)

	reqBody := map[string]any{
		"threadId":   req.ThreadID,
		"resourceId": userIDStr,
		"inputData":  inputData,
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encode request"})
		return
	}

	resp, err := mastraClient(60*time.Second).Post(agentEndpoint, "application/json", bytes.NewBuffer(jsonData))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start deep search"})
		return
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read response"})
		return
	}

	fmt.Printf("Deep search response status: %d, body: %s\n", resp.StatusCode, string(body))

	if resp.StatusCode != http.StatusOK {
		limiter.Rollback(userIDUint, "deep_search")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Deep search failed", "status": resp.StatusCode, "body": string(body)})
		return
	}

	var result map[string]any
	if err := json.Unmarshal(body, &result); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid workflow response"})
		return
	}

	status, _ := result["status"].(string)
	if status != "suspended" {
		limiter.Rollback(userIDUint, "deep_search")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Workflow did not suspend", "status": status})
		return
	}

	c.JSON(http.StatusOK, result)
}

func ResumeShoppingWorkflow(c *gin.Context) {
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	var req ResumeWorkflowRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	if req.RunID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "runId required"})
		return
	}

	userIDUint, _ := convertUserID(userID)
	userIDStr := fmt.Sprintf("%d", userIDUint)

	jsonData, err := json.Marshal(map[string]any{
		"runId":      req.RunID,
		"threadId":   req.ThreadID,
		"resourceId": userIDStr,
		"resumeData": req.ResumeData,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encode request"})
		return
	}

	resumeURL := fmt.Sprintf("%s/api/workflow/deep-search/resume", config.Get().AgentURL)
	resp, err := mastraClient(90*time.Second).Post(resumeURL, "application/json", bytes.NewBuffer(jsonData))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to resume workflow"})
		return
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read response"})
		return
	}

	c.Data(resp.StatusCode, "application/json", body)
}
