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
		c.JSON(http.StatusBadRequest, gin.H{"error": "currency required"})
		return 
	}
	if req.InputData.Gender == "" {
		req.InputData.Gender = "unisex"
	}

	base := fmt.Sprintf(workflowBase, config.Get().AgentURL)

	createResp, err := mastraClient(10*time.Second).Post(base+"/create-run", "application/json", nil)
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

	jsonData, err := json.Marshal(map[string]any{"inputData": inputData})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encode request"})
		return
	}

	execURL := fmt.Sprintf("%s/start-async?runId=%s", base, runResult.RunID)
	execReq, err := http.NewRequest("POST", execURL, bytes.NewBuffer(jsonData))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create execute request"})
		return
	}
	execReq.Header.Set("Content-Type", "application/json")

	execResp, err := mastraClient(60 * time.Second).Do(execReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start workflow", "details": err.Error()})
		return
	}
	defer execResp.Body.Close()

	body, err := io.ReadAll(execResp.Body)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read response"})
		return
	}

	fmt.Printf("Workflow response status: %d, body: %s\n", execResp.StatusCode, string(body))

	if execResp.StatusCode != http.StatusOK {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Workflow failed", "status": execResp.StatusCode, "body": string(body)})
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

	result["runId"] = runResult.RunID
	c.JSON(http.StatusOK, result)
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
	jsonData, err := json.Marshal(map[string]any{
		"stepId":     req.StepID,
		"resumeData": req.ResumeData,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encode request"})
		return
	}

	// Resume the workflow
	resumeURL := fmt.Sprintf("%s/resume?runId=%s", base, req.RunID)
	resumeReq, err := http.NewRequest("POST", resumeURL, bytes.NewBuffer(jsonData))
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

	// Poll for the final result
	var result map[string]any
	for i := 0; i < 30; i++ {
		time.Sleep(2 * time.Second)

		getReq, _ := http.NewRequest("GET", fmt.Sprintf("%s/runs/%s", base, req.RunID), nil)
		getResp, err := mastraClient(10 * time.Second).Do(getReq)
		if err != nil || getResp.StatusCode != http.StatusOK {
			continue
		}

		body, _ := io.ReadAll(getResp.Body)
		getResp.Body.Close()

		if err := json.Unmarshal(body, &result); err != nil {
			continue
		}

		// Check if workflow is no longer suspended
		status, _ := result["status"].(string)
		if status != "suspended" && status != "waiting" {
			c.JSON(http.StatusOK, result)
			return
		}
	}

	// If we timed out, return the last known state
	c.JSON(http.StatusOK, result)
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

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read response"})
		return
	}
	c.Data(resp.StatusCode, "application/json", body)
}
