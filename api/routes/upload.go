package routes

import (
	"api/util"
	"fmt"
	"log/slog"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func Upload(c *gin.Context) {
	f, err := c.FormFile("image")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("no img: %v", err)})
		return
	}

	if f == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "nil file"})
		return
	}

	ext := strings.ToLower(filepath.Ext(f.Filename))
	if ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".webp" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "bad fmt"})
		return
	}

	if f.Size > 10*1024*1024 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "too large (>10MB)"})
		return
	}

	src, err := f.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "open fail"})
		return
	}
	defer src.Close()

	name := fmt.Sprintf("%d_%s%s", time.Now().Unix(), uuid.New().String(), ext)

	typ := "image/jpeg"
	if ext == ".png" {
		typ = "image/png"
	} else if ext == ".webp" {
		typ = "image/webp"
	}

	url, err := util.Put(c.Request.Context(), name, src, f.Size, typ)
	if err != nil {
		slog.Error("S3 up fail", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "up fail"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"path": url})
}
