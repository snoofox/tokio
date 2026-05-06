package routes

import (
	"api/config"
	"api/util"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const defaultTryOnPrompt = "Show how the clothing item in the second image would look when worn by the person in the first image. Generate a realistic virtual try-on result with proper fit, drape, and lighting."

func TryOn(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	cfg := config.Get()

	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not authenticated"})
		return
	}
	uid, err := util.ConvertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "invalid user ID"})
		return
	}

	lim := util.NewFeatureLimiter(db)
	usage, err := lim.CheckAndIncrement(uid, "try_on")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check usage limit"})
		return
	}
	if !usage.Allowed {
		c.JSON(http.StatusTooManyRequests, gin.H{
			"error":     "daily try-on limit exceeded",
			"remaining": 0,
			"limit":     usage.Limit,
		})
		return
	}

	userFile, err := c.FormFile("user_image")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "user_image required"})
		return
	}

	productImageURL := c.PostForm("product_image_url")
	if productImageURL == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "product_image_url required"})
		return
	}

	if userFile.Size > 10*1024*1024 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "image too large (max 10MB)"})
		return
	}

	prompt := c.PostForm("prompt")
	if prompt == "" {
		prompt = defaultTryOnPrompt
	}

	fit := c.PostForm("fit")
	fabric := c.PostForm("fabric")
	if fit != "" || fabric != "" {
		details := []string{}
		if fit != "" {
			details = append(details, fmt.Sprintf("fit: %s", fit))
		}
		if fabric != "" {
			details = append(details, fmt.Sprintf("fabric: %s", fabric))
		}
		prompt = fmt.Sprintf("%s Product details: %s.", prompt, strings.Join(details, ", "))
	}

	width := c.DefaultPostForm("width", "512")
	height := c.DefaultPostForm("height", "512")

	userReader, err := userFile.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "cannot read user image"})
		return
	}
	defer userReader.Close()

	proxiedURL := util.ProxyImageURL(productImageURL)
	productResp, err := http.Get(proxiedURL)
	if err != nil {
		lim.Rollback(uid, "try_on")
		c.JSON(http.StatusBadGateway, gin.H{"error": "cannot fetch product image"})
		return
	}
	defer productResp.Body.Close()

	if productResp.StatusCode != http.StatusOK {
		lim.Rollback(uid, "try_on")
		c.JSON(http.StatusBadGateway, gin.H{"error": "cannot fetch product image"})
		return
	}

	cfURL := fmt.Sprintf(
		"https://api.cloudflare.com/client/v4/accounts/%s/ai/run/@cf/black-forest-labs/flux-2-klein-4b",
		cfg.CFAccountID,
	)

	var body bytes.Buffer
	w := multipart.NewWriter(&body)

	w.WriteField("prompt", prompt)
	w.WriteField("width", width)
	w.WriteField("height", height)

	part, err := w.CreateFormFile("input_image_0", "user"+extFromMime(userFile.Header.Get("Content-Type")))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "form error"})
		return
	}
	io.Copy(part, userReader)

	part, err = w.CreateFormFile("input_image_1", "product"+extFromMime(productResp.Header.Get("Content-Type")))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "form error"})
		return
	}
	io.Copy(part, productResp.Body)

	w.Close()

	httpClient := &http.Client{}
	req, err := http.NewRequest("POST", cfURL, &body)
	if err != nil {
		lim.Rollback(uid, "try_on")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "request error"})
		return
	}
	req.Header.Set("Authorization", "Bearer "+cfg.CFToken)
	req.Header.Set("Content-Type", w.FormDataContentType())

	resp, err := httpClient.Do(req)
	if err != nil {
		slog.Error("Cloudflare request failed", "err", err)
		lim.Rollback(uid, "try_on")
		c.JSON(http.StatusBadGateway, gin.H{"error": "AI service unavailable"})
		return
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		lim.Rollback(uid, "try_on")
		c.JSON(http.StatusBadGateway, gin.H{"error": "read response failed"})
		return
	}

	if resp.StatusCode != http.StatusOK {
		slog.Error("Cloudflare returned error", "status", resp.StatusCode, "body", string(respBody))
		lim.Rollback(uid, "try_on")
		c.JSON(http.StatusBadGateway, gin.H{"error": "AI generation failed"})
		return
	}

	var cfResp struct {
		Success bool `json:"success"`
		Result  struct {
			Image string `json:"image"`
		} `json:"result"`
		Errors []struct {
			Message string `json:"message"`
		} `json:"errors"`
	}

	if err := json.Unmarshal(respBody, &cfResp); err != nil {
		lim.Rollback(uid, "try_on")
		c.JSON(http.StatusBadGateway, gin.H{"error": "invalid AI response"})
		return
	}

	if !cfResp.Success || cfResp.Result.Image == "" {
		lim.Rollback(uid, "try_on")
		msg := "AI generation failed"
		if len(cfResp.Errors) > 0 {
			msg = cfResp.Errors[0].Message
		}
		c.JSON(http.StatusBadGateway, gin.H{"error": msg})
		return
	}

	if _, err := base64.StdEncoding.DecodeString(cfResp.Result.Image); err != nil {
		lim.Rollback(uid, "try_on")
		c.JSON(http.StatusBadGateway, gin.H{"error": "invalid image data"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"image":     cfResp.Result.Image,
		"remaining": usage.Remaining - 1,
	})
}

func extFromMime(mime string) string {
	switch strings.ToLower(mime) {
	case "image/png":
		return ".png"
	case "image/webp":
		return ".webp"
	default:
		return ".jpg"
	}
}
