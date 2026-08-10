package routes

import (
	"api/libs"
	"bytes"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func Upload(ctx *gin.Context) {
	f, err := ctx.FormFile("image")
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "an image is required"})
		return
	}

	ext := strings.ToLower(filepath.Ext(f.Filename))
	if ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".webp" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "bad fmt"})
		return
	}

	if f.Size > 10*1024*1024 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "too large (>10MB)"})
		return
	}

	src, err := f.Open()
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "open fail"})
		return
	}
	defer src.Close()

	data, err := io.ReadAll(src)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "read fail"})
		return
	}

	variants, err := libs.ProcessImage(data)
	if err != nil {
		// undecodable bytes or exceeds the safe pixel cap -> don't accept
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "unprocessable image"})
		return
	}

	base := fmt.Sprintf("%d_%s", time.Now().Unix(), uuid.New().String())

	urls := make(map[string]string, len(variants))
	for suffix, b := range variants {
		key := base + suffix + ".webp"
		url, err := libs.Put(ctx.Request.Context(), key, bytes.NewReader(b), int64(len(b)), "image/webp")
		if err != nil {
			slog.Error("S3 up fail", "err", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "up fail"})
			return
		}
		urls[suffix] = url
	}

	ctx.JSON(http.StatusOK, gin.H{"path": urls[""], "thumb": urls["_thumb"]})
}
