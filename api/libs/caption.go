package libs

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"api/config"
	"api/models"

	"gorm.io/gorm"
)

var captionClient = &http.Client{Timeout: 10 * time.Minute}

func GenCaption(db *gorm.DB, uid uint, pics []string) {
	if len(pics) == 0 {
		return
	}

	caption, err := requestCaption(pics[0], "person", "")
	if err != nil || caption == "" {
		slog.Error("caption_failed", "uid", uid, "err", err)
		return
	}

	db = db.WithContext(context.Background())
	if err := db.Model(&models.User{}).Where("id = ?", uid).Update("caption", caption).Error; err != nil {
		slog.Error("caption_update_err", "uid", uid, "err", err)
		return
	}

	slog.Info("caption_ok", "uid", uid)
}

func GenItemCaption(db *gorm.DB, uid uint, itemID uint, imageURL, category string) {
	caption, err := requestCaption(imageURL, "product", category)
	if err != nil || caption == "" {
		slog.Error("item_caption_failed", "uid", uid, "item", itemID, "err", err)
		return
	}

	db = db.WithContext(context.Background())
	if err := db.Model(&models.WardrobeItem{}).Where("id = ? AND user_id = ?", itemID, uid).Update("caption", caption).Error; err != nil {
		slog.Error("item_caption_update_err", "uid", uid, "item", itemID, "err", err)
		return
	}

	slog.Info("item_caption_ok", "uid", uid, "item", itemID)
}

func requestCaption(imageURL, task, category string) (string, error) {
	cfg := config.Get()
	if cfg.ModalCaptionURL == "" {
		return "", errors.New("MODAL_CAPTION_URL not set")
	}

	payload := map[string]string{
		"image_url": imageURL,
		"task":      task,
		"category":  category,
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}

	req, err := http.NewRequest("POST", cfg.ModalCaptionURL, bytes.NewBuffer(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Modal-Key", cfg.ModalKey)
	req.Header.Set("Modal-Secret", cfg.ModalSecret)

	resp, err := captionClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("caption status %d", resp.StatusCode)
	}

	var res struct {
		Caption string `json:"caption"`
		Error   string `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil {
		return "", err
	}
	if res.Error != "" {
		return "", errors.New(res.Error)
	}
	return res.Caption, nil
}
