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
	"gorm.io/gorm"
)

func mastraClient(timeout time.Duration) *http.Client {
	return &http.Client{Timeout: timeout}
}

func StartShoppingWorkflow(c *gin.Context) {
	var req struct {
		ThreadID  string `json:"threadId"`
		InputData struct {
			UserPrompt string   `json:"userPrompt"`
			Currency   string   `json:"currency"`
			Gender     string   `json:"gender"`
			MinPrice   *float64 `json:"minPrice,omitempty"`
			MaxPrice   *float64 `json:"maxPrice,omitempty"`
		} `json:"inputData"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	db := c.MustGet("db").(*gorm.DB)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}
	uid, err := util.ConvertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}
	lim := util.NewFeatureLimiter(db)
	usage, err := lim.CheckAndIncrement(uid, "deep_search")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to check usage limit"})
		return
	}
	if !usage.Allowed {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "Daily deep search limit exceeded", "remaining": 0})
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

	uidStr := fmt.Sprintf("%d", uid)

	// map[string]any used for heterogeneous JSON payload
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

	// map[string]any used for heterogeneous JSON payload
	reqBody := map[string]any{
		"threadId":   req.ThreadID,
		"resourceId": uidStr,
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

	if resp.StatusCode != http.StatusOK {
		lim.Rollback(uid, "deep_search")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Deep search failed", "status": resp.StatusCode, "body": string(body)})
		return
	}

	// map[string]any used for heterogeneous JSON response
	var result map[string]any
	if err := json.Unmarshal(body, &result); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid workflow response"})
		return
	}

	status, _ := result["status"].(string)
	if status != "suspended" {
		lim.Rollback(uid, "deep_search")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Workflow did not suspend", "status": status})
		return
	}

	result["remaining"] = usage.Remaining
	c.JSON(http.StatusOK, result)
}

func ResumeShoppingWorkflow(c *gin.Context) {
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	var req struct {
		RunID      string         `json:"runId"`
		ThreadID   string         `json:"threadId"`
		ResumeData map[string]any `json:"resumeData"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	if req.RunID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "runId required"})
		return
	}

	uid, _ := util.ConvertUserID(userID)
	uidStr := fmt.Sprintf("%d", uid)

	// map[string]any used for heterogeneous JSON payload
	jsonData, err := json.Marshal(map[string]any{
		"runId":      req.RunID,
		"threadId":   req.ThreadID,
		"resourceId": uidStr,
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
