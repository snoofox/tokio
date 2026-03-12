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

	base := fmt.Sprintf(workflowBase, config.Get().AgentURL)
	jsonData, err := json.Marshal(map[string]any{
		"stepId":     req.StepID,
		"resumeData": req.ResumeData,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encode request"})
		return
	}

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

		status, _ := result["status"].(string)
		if status != "suspended" && status != "waiting" {
			go saveDeepSearchResult(req.ThreadID, userIDStr, result)
			c.JSON(http.StatusOK, result)
			return
		}
	}

	c.JSON(http.StatusOK, result)
}

func saveDeepSearchResult(threadID, userIDStr string, result map[string]any) {
	if threadID == "" {
		return
	}

	var recommendations []any

	if r, ok := result["result"].(map[string]any); ok {
		if recs, ok := r["recommendations"].([]any); ok {
			recommendations = recs
		}
	}

	if recommendations == nil {
		if payload, ok := result["payload"].(map[string]any); ok {
			if r, ok := payload["result"].(map[string]any); ok {
				if recs, ok := r["recommendations"].([]any); ok {
					recommendations = recs
				}
			}
		}
	}

	if recommendations == nil {
		if resultStr, ok := result["result"].(string); ok {
			var parsed map[string]any
			if json.Unmarshal([]byte(resultStr), &parsed) == nil {
				if recs, ok := parsed["recommendations"].([]any); ok {
					recommendations = recs
				}
			}
		}
	}

	if len(recommendations) == 0 {
		fmt.Printf("saveDeepSearchResult: no recommendations found in result for thread %s\n", threadID)
		return
	}

	content := fmt.Sprintf("Here are %d similar products.", len(recommendations))

	saveReq := map[string]any{
		"threadId":        threadID,
		"resourceId":      userIDStr,
		"content":         content,
		"recommendations": recommendations,
	}
	jsonData, _ := json.Marshal(saveReq)

	agentURL := fmt.Sprintf("%s/api/workflow/deep-search/save-result", config.Get().AgentURL)
	resp, err := mastraClient(10*time.Second).Post(agentURL, "application/json", bytes.NewBuffer(jsonData))
	if err != nil {
		fmt.Printf("saveDeepSearchResult: failed to call save endpoint: %v\n", err)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		fmt.Printf("saveDeepSearchResult: save endpoint returned %d: %s\n", resp.StatusCode, string(body))
	}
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
