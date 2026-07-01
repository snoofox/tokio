package routes

import (
	"api/config"
	"api/libs"
	"api/utils"
	"bytes"
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	_ "image/jpeg"
	"image/png"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"strings"

	"github.com/fogleman/gg"
	"github.com/gin-gonic/gin"
	"github.com/golang/freetype/truetype"
	"golang.org/x/image/webp"
	"gorm.io/gorm"
)

//go:embed assets/poppins-bold.ttf
var poppinsFont []byte

const (
	defaultTryOnPrompt = "A highly photorealistic photo of the person in image 0 wearing the exact garment from image 1. Maintain the original facial identity, skin tone, body proportions, pose, and background exactly as in image 0."
	maxImageSize       = 10 * 1024 * 1024
	maxImageDim        = 512
)

func TryOn(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	cfg := config.Get()

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}


	userFile, err := ctx.FormFile("user_image")
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "user_image required"})
		return
	}
	if userFile.Size > maxImageSize {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "image too large (max 10MB)"})
		return
	}

	mime := userFile.Header.Get("Content-Type")
	ext, ok := utils.GetExt(mime)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "unsupported image format (jpeg, png, webp only)"})
		return
	}

	productImageURL := ctx.PostForm("product_image_url")
	if productImageURL == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "product_image_url required"})
		return
	}

	prompt := ctx.PostForm("prompt")
	if prompt == "" {
		prompt = defaultTryOnPrompt
	}
	if fit, fabric := ctx.PostForm("fit"), ctx.PostForm("fabric"); fit != "" || fabric != "" {
		details := []string{}
		if fit != "" {
			details = append(details, fmt.Sprintf("fit: %s", fit))
		}
		if fabric != "" {
			details = append(details, fmt.Sprintf("fabric: %s", fabric))
		}
		prompt = fmt.Sprintf("%s Product details: %s.", prompt, strings.Join(details, ", "))
	}

	width := ctx.DefaultPostForm("width", "512")
	height := ctx.DefaultPostForm("height", "512")

	userReader, err := userFile.Open()
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cannot read user image"})
		return
	}
	defer userReader.Close()

	userBytes, err := io.ReadAll(userReader)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cannot read user image"})
		return
	}
	if err := validateImg(userBytes, mime); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	lim := libs.NewFeatureLimiter(db)
	usage, err := lim.Consume(uid, "try_on")
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check usage limit"})
		return
	}
	if !usage.Allowed {
		title := "Premium Feature"
		desc := "Virtual try-on is exclusively available on premium plans. Upgrade to get access."
		if usage.Reason == "quota_exceeded" {
			title = "Try-On Limit Reached"
			desc = "You've used all your try-ons. Wait until tomorrow or upgrade your plan."
		}
		ctx.JSON(http.StatusPaymentRequired, gin.H{
			"title":       title,
			"description": desc,
		})
		return
	}

	pURL := utils.ProxyImageURL(productImageURL)
	client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	pResp, err := client.Get(pURL)
	if err != nil || pResp.StatusCode != http.StatusOK {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cannot fetch product image"})
		return
	}
	defer pResp.Body.Close()

	productBytes, err := io.ReadAll(pResp.Body)
	if err != nil {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "cannot read product image"})
		return
	}
	productMime := pResp.Header.Get("Content-Type")
	if _, ok := utils.GetExt(productMime); !ok {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "product image format not supported"})
		return
	}
	if err := validateImg(productBytes, productMime); err != nil {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "product image: " + err.Error()})
		return
	}

	cfURL := fmt.Sprintf(
		"https://api.cloudflare.com/client/v4/accounts/%s/ai/run/@cf/black-forest-labs/flux-2-klein-4b",
		cfg.CFAccountID,
	)

	var b bytes.Buffer
	w := multipart.NewWriter(&b)
	w.WriteField("prompt", prompt)
	w.WriteField("width", width)
	w.WriteField("height", height)

	if err := fwrite(w, "input_image_0", "user"+ext, userBytes); err != nil {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "form error"})
		return
	}
	productExt, _ := utils.GetExt(productMime)
	if err := fwrite(w, "input_image_1", "product"+productExt, productBytes); err != nil {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "form error"})
		return
	}
	w.Close()

	req, err := http.NewRequest("POST", cfURL, &b)
	if err != nil {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "request error"})
		return
	}
	req.Header.Set("Authorization", "Bearer "+cfg.CFToken)
	req.Header.Set("Content-Type", w.FormDataContentType())

	resp, err := (&http.Client{}).Do(req)
	if err != nil {
		slog.Error("cf_req_err", "err", err)
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "AI service unavailable"})
		return
	}
	defer resp.Body.Close()

	rBody, err := io.ReadAll(resp.Body)
	if err != nil {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "read response failed"})
		return
	}
	if resp.StatusCode != http.StatusOK {
		slog.Error("cf_err", "status", resp.StatusCode, "body", string(rBody))
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "AI generation failed"})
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
	if err := json.Unmarshal(rBody, &cfResp); err != nil {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "invalid AI response"})
		return
	}
	if !cfResp.Success || cfResp.Result.Image == "" {
		lim.Rollback(uid, "try_on")
		msg := "AI generation failed"
		if len(cfResp.Errors) > 0 {
			msg = cfResp.Errors[0].Message
		}
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": msg})
		return
	}
	imgBytes, err := base64.StdEncoding.DecodeString(cfResp.Result.Image)
	if err != nil {
		lim.Rollback(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "invalid image data"})
		return
	}

	img, _, err := image.Decode(bytes.NewReader(imgBytes))
	if err == nil {
		dc := gg.NewContextForImage(img)

		font, err := truetype.Parse(poppinsFont)
		if err == nil {
			face := truetype.NewFace(font, &truetype.Options{Size: 36})
			dc.SetFontFace(face)

			text := "tokio"
			dot := "."
			w1, h1 := dc.MeasureString(text)
			w2, _ := dc.MeasureString(dot)

			x := float64(dc.Width()) - (w1 + w2) - 24
			y := float64(dc.Height()) - h1 + 16

			// Only draw the shadow for the white text so the pink dot stays crisp!
			dc.SetColor(color.RGBA{0, 0, 0, 100})
			dc.DrawString(text, x+1, y+1)

			dc.SetColor(color.RGBA{255, 255, 255, 240})
			dc.DrawString(text, x, y)

			// Hot pink dot (brand color)
			dc.SetColor(color.RGBA{255, 0, 110, 255})
			dc.DrawString(dot, x+w1, y)

			var outBuf bytes.Buffer
			if err := png.Encode(&outBuf, dc.Image()); err == nil {
				cfResp.Result.Image = base64.StdEncoding.EncodeToString(outBuf.Bytes())
			}
		}
	}

	ctx.JSON(http.StatusOK, gin.H{
		"image": cfResp.Result.Image,
	})
}

func validateImg(data []byte, mime string) error {
	r := bytes.NewReader(data)
	var err error
	if strings.Contains(mime, "webp") {
		_, err = webp.DecodeConfig(r)
	} else {
		_, _, err = image.DecodeConfig(r)
	}
	if err != nil {
		return fmt.Errorf("cannot decode image")
	}
	return nil
}

func fwrite(w *multipart.Writer, field, filename string, data []byte) error {
	part, err := w.CreateFormFile(field, filename)
	if err != nil {
		return err
	}
	_, err = part.Write(data)
	return err
}
