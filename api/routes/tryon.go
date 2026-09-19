package routes

import (
	"api/config"
	"api/libs"
	"api/models"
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
	"net/http"
	"time"

	"github.com/fogleman/gg"
	"github.com/gin-gonic/gin"
	"github.com/golang/freetype/truetype"
	_ "golang.org/x/image/webp"
	"gorm.io/gorm"
)

//go:embed assets/poppins-bold.ttf
var poppinsFont []byte

const (
	maxImageSize = 10 * 1024 * 1024
	falEndpoint  = "https://fal.run/fal-ai/fashn/tryon/v1.6"
)

var falCategory = map[string]string{
	"Tops":       "tops",
	"Bottoms":    "bottoms",
	"Dresses":    "one-pieces",
	"Outerwear":  "tops",
	"Activewear": "auto",
	"Ethnicwear": "auto",
	"Innerwear":  "auto",
	"Sets":       "auto",
}

var (
	falClient       = &http.Client{Timeout: 3 * time.Minute}
	watermarkClient = &http.Client{Timeout: 60 * time.Second}
)

func TryOn(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	cfg := config.Get()

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	ctx.Request.Body = http.MaxBytesReader(ctx.Writer, ctx.Request.Body, maxImageSize+(1<<20))
	userFile, err := ctx.FormFile("user_image")
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "user_image required"})
		return
	}
	if userFile.Size > maxImageSize {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "image too large (max 10MB)"})
		return
	}

	productID := ctx.PostForm("product_id")
	if productID == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "product_id required"})
		return
	}

	var product models.Product
	if err := db.Select("id, category, images").First(&product, "id = ? AND status = ?", productID, "Published").Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	falCat, supported := falCategory[product.Category]
	if !supported {
		ctx.JSON(http.StatusBadRequest, gin.H{
			"error": "try-on is only supported for clothing. " +
				"Footwear, bags, jewellery, headwear, and accessories are not compatible with the try-on model.",
		})
		return
	}

	var productImages []string
	if err := json.Unmarshal(product.Images, &productImages); err != nil || len(productImages) == 0 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "product has no images"})
		return
	}
	garmentURL := utils.ProxyImageURL(productImages[0])

	userReader, err := userFile.Open()
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cannot read user_image"})
		return
	}
	defer userReader.Close()

	userBytes, err := io.ReadAll(userReader)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "cannot read user_image"})
		return
	}
	_, format, err := image.DecodeConfig(bytes.NewReader(userBytes))
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "cannot decode image"})
		return
	}
	modelImageData := fmt.Sprintf("data:image/%s;base64,%s", format, base64.StdEncoding.EncodeToString(userBytes))

	ledger := libs.NewLedger(db)
	spent, err := ledger.Spend(uid, "try_on")
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check credits"})
		return
	}
	if !spent {
		ctx.JSON(http.StatusPaymentRequired, gin.H{
			"title":       "Not Enough Credits",
			"description": "You don't have enough credits for a try-on. Top up to continue.",
		})
		return
	}

	payload := map[string]any{
		"model_image":   modelImageData,
		"garment_image": garmentURL,
		"category":      falCat,
		"num_samples":   1,
		"output_format": "png",
	}

	body, err := json.Marshal(payload)
	if err != nil {
		ledger.Refund(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "request error"})
		return
	}

	req, err := http.NewRequestWithContext(ctx.Request.Context(), "POST", falEndpoint, bytes.NewReader(body))
	if err != nil {
		ledger.Refund(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "request error"})
		return
	}
	req.Header.Set("Authorization", "Key "+cfg.FalKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := falClient.Do(req)
	if err != nil {
		slog.Error("fal_req_err", "err", err)
		ledger.Refund(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Service unavailable"})
		return
	}
	defer resp.Body.Close()

	rBody, err := io.ReadAll(resp.Body)
	if err != nil {
		ledger.Refund(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "read response failed"})
		return
	}
	if resp.StatusCode != http.StatusOK {
		slog.Error("fal_err", "status", resp.StatusCode, "body", string(rBody))
		ledger.Refund(uid, "try_on")
		if resp.StatusCode == http.StatusUnprocessableEntity {
			ctx.JSON(http.StatusUnprocessableEntity, gin.H{
				"error": "Couldn't find a person in that photo. Use a clear front-facing shot with your full upper body visible, good lighting, and nothing covering you.",
			})
			return
		}
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Generation failed"})
		return
	}

	var falResp struct {
		Images []struct {
			URL string `json:"url"`
		} `json:"images"`
	}
	if err := json.Unmarshal(rBody, &falResp); err != nil || len(falResp.Images) == 0 || falResp.Images[0].URL == "" {
		slog.Error("fal_parse_err", "body", string(rBody))
		ledger.Refund(uid, "try_on")
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "invalid response from generation service"})
		return
	}

	imageURL := falResp.Images[0].URL
	finalImage := imageURL

	func() {
		req, err := http.NewRequestWithContext(ctx.Request.Context(), http.MethodGet, imageURL, nil)
		if err != nil {
			return
		}
		dlResp, err := watermarkClient.Do(req)
		if err != nil {
			return
		}
		defer dlResp.Body.Close()
		if dlResp.StatusCode != http.StatusOK {
			io.Copy(io.Discard, dlResp.Body)
			return
		}
		img, _, err := image.Decode(io.LimitReader(dlResp.Body, maxImageSize))
		if err != nil {
			return
		}
		font, err := truetype.Parse(poppinsFont)
		if err != nil {
			return
		}
		dc := gg.NewContextForImage(img)
		dc.SetFontFace(truetype.NewFace(font, &truetype.Options{Size: 36}))
		text, dot := "tokio", "."
		w1, h1 := dc.MeasureString(text)
		w2, _ := dc.MeasureString(dot)
		x, y := float64(dc.Width())-(w1+w2)-24, float64(dc.Height())-h1+16

		dc.SetColor(color.RGBA{0, 0, 0, 100})
		dc.DrawString(text, x+1, y+1)
		dc.SetColor(color.RGBA{255, 255, 255, 240})
		dc.DrawString(text, x, y)
		dc.SetColor(color.RGBA{255, 0, 110, 255})
		dc.DrawString(dot, x+w1, y)

		var out bytes.Buffer
		if err := png.Encode(&out, dc.Image()); err == nil {
			finalImage = "data:image/png;base64," + base64.StdEncoding.EncodeToString(out.Bytes())
		}
	}()
	if finalImage == imageURL {
		slog.Warn("watermark_failed")
	}

	ctx.JSON(http.StatusOK, gin.H{"image": finalImage})
}
