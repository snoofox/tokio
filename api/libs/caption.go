package libs

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"time"

	"api/config"
	"api/models"

	"gorm.io/gorm"
)

func GenCaption(db *gorm.DB, uid uint, pics []string) {
	db = db.WithContext(context.Background())

	if len(pics) == 0 {
		return
	}

	cfg := config.Get()
	if cfg.ModalCaptionURL == "" {
		slog.Error("caption_skip", "err", "MODAL_CAPTION_URL not set")
		return
	}

	payload := map[string]string{"image_url": pics[0]}
	body, _ := json.Marshal(payload)

	req, err := http.NewRequest("POST", cfg.ModalCaptionURL, bytes.NewBuffer(body))
	if err != nil {
		slog.Error("caption_req_create_err", "uid", uid, "err", err)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Modal-Key", cfg.ModalKey)
	req.Header.Set("Modal-Secret", cfg.ModalSecret)

	client := &http.Client{Timeout: 10 * time.Minute}
	resp, err := client.Do(req)
	if err != nil {
		slog.Error("caption_req_err", "uid", uid, "err", err)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		slog.Error("caption_status_err", "uid", uid, "status", resp.StatusCode)
		return
	}

	var res struct {
		Caption string `json:"caption"`
		Error   string `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil {
		slog.Error("caption_decode_err", "uid", uid, "err", err)
		return
	}

	if res.Error != "" {
		slog.Error("caption_model_err", "uid", uid, "err", res.Error)
		return
	}
	if res.Caption == "" {
		slog.Error("caption_empty", "uid", uid)
		return
	}

	if err := db.Model(&models.User{}).Where("id = ?", uid).Update("caption", res.Caption).Error; err != nil {
		slog.Error("caption_update_err", "uid", uid, "err", err)
		return
	}

	slog.Info("caption_ok", "uid", uid)
}
