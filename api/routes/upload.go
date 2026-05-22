package routes

import (
	"api/libs"
	"fmt"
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
		ctx.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("no img: %v", err)})
		return
	}

	if f == nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "nil file"})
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

	name := fmt.Sprintf("%d_%s%s", time.Now().Unix(), uuid.New().String(), ext)

	typ := "image/jpeg"
	switch ext {
	case ".png":
		typ = "image/png"
	case ".webp":
		typ = "image/webp"
	}

	url, err := libs.Put(ctx.Request.Context(), name, src, f.Size, typ)
	if err != nil {
		slog.Error("S3 up fail", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "up fail"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"path": url})
}
