package routes

import (
	"api/config"
	"api/util"
	"bufio"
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
	InputData ShoppingWorkflowInput `json:"inputData"`
}

type ResumeWorkflowRequest struct {
	RunID      string         `json:"runId"`
	StepID     string         `json:"stepId"`
	ResumeData map[string]any `json:"resumeData"`
}

const workflowBase = "%s/api/workflows/shopping-search"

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
		req.InputData.Currency = "USD"
	}
	if req.InputData.Gender == "" {
		req.InputData.Gender = "unisex"
	}

	base := fmt.Sprintf(workflowBase, config.Get().AgentURL)

	// step 1 — create run
	createResp, err := mastraClient(10 * time.Second).Post(base+"/create-run", "application/json", nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create workflow run"})
		return
	}
	defer createResp.Body.Close()

	var runResult struct {
		RunID string `json:"runId"`
	}
	if err := json.NewDecoder(createResp.Body).Decode(&runResult); err != nil || runResult.RunID == "" {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse run ID"})
		return
	}

	// step 2 — stream
	inputData := map[string]any{
		"userPrompt": req.InputData.UserPrompt,
		"currency":   req.InputData.Currency,
		"gender":     req.InputData.Gender,
	}
	if req.InputData.MinPrice != nil {
		inputData["minPrice"] = *req.InputData.MinPrice
	}
	if req.InputData.MaxPrice != nil {
		inputData["maxPrice"] = *req.InputData.MaxPrice
	}

	jsonData, _ := json.Marshal(map[string]any{"inputData": inputData})
	streamURL := fmt.Sprintf("%s/stream?runId=%s", base, runResult.RunID)
	streamReq, err := http.NewRequest("POST", streamURL, bytes.NewBuffer(jsonData))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create stream request"})
		return
	}
	streamReq.Header.Set("Content-Type", "application/json")

	streamResp, err := mastraClient(0).Do(streamReq) // no timeout for streaming
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start workflow stream"})
		return
	}
	defer streamResp.Body.Close()

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	flusher, ok := c.Writer.(http.Flusher)
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Streaming not supported"})
		return
	}

	scanner := bufio.NewReader(streamResp.Body)
	for {
		line, err := scanner.ReadString('\n')
		if len(line) > 0 {
			fmt.Fprint(c.Writer, line)
			flusher.Flush()
		}
		if err != nil {
			break
		}
	}
}

func ResumeShoppingWorkflow(c *gin.Context) {
	_, ok := c.Get("uid")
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

	base := fmt.Sprintf(workflowBase, config.Get().AgentURL)
	jsonData, _ := json.Marshal(map[string]any{
		"runId":      req.RunID,
		"stepId":     req.StepID,
		"resumeData": req.ResumeData,
	})

	resumeReq, err := http.NewRequest("POST", base+"/resume", bytes.NewBuffer(jsonData))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create resume request"})
		return
	}
	resumeReq.Header.Set("Content-Type", "application/json")

	resp, err := mastraClient(60 * time.Second).Do(resumeReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to resume workflow"})
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	c.Data(resp.StatusCode, "application/json", body)
}

func GetShoppingWorkflowResult(c *gin.Context) {
	_, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	runID := c.Param("runId")
	if runID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "runId required"})
		return
	}

	url := fmt.Sprintf(workflowBase+"/runs/%s", config.Get().AgentURL, runID)
	resp, err := mastraClient(10 * time.Second).Get(url)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get workflow result"})
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	c.Data(resp.StatusCode, "application/json", body)
}

func CreateShoppingWorkflowRun(c *gin.Context) {
	_, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	url := fmt.Sprintf(workflowBase+"/create-run", config.Get().AgentURL)
	resp, err := mastraClient(10 * time.Second).Post(url, "application/json", nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create workflow run"})
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	c.Data(resp.StatusCode, "application/json", body)
}

func StreamShoppingWorkflow(c *gin.Context) {
	_, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	runID := c.Query("runId")
	if runID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "runId required"})
		return
	}

	var req StartWorkflowRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	inputData := map[string]any{
		"userPrompt": req.InputData.UserPrompt,
		"currency":   req.InputData.Currency,
		"gender":     req.InputData.Gender,
	}
	if req.InputData.MinPrice != nil {
		inputData["minPrice"] = *req.InputData.MinPrice
	}
	if req.InputData.MaxPrice != nil {
		inputData["maxPrice"] = *req.InputData.MaxPrice
	}

	jsonData, _ := json.Marshal(map[string]any{"inputData": inputData})
	streamURL := fmt.Sprintf(workflowBase+"/stream?runId=%s", config.Get().AgentURL, runID)
	streamReq, err := http.NewRequest("POST", streamURL, bytes.NewBuffer(jsonData))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create stream request"})
		return
	}
	streamReq.Header.Set("Content-Type", "application/json")

	resp, err := mastraClient(0).Do(streamReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start workflow stream"})
		return
	}
	defer resp.Body.Close()

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	flusher, ok := c.Writer.(http.Flusher)
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Streaming not supported"})
		return
	}

	scanner := bufio.NewReader(resp.Body)
	for {
		line, err := scanner.ReadString('\n')
		if len(line) > 0 {
			fmt.Fprint(c.Writer, line)
			flusher.Flush()
		}
		if err != nil {
			break
		}
	}
}
