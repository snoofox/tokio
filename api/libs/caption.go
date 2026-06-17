package libs

import (
	"api/models"
	"log/slog"
	"time"

	"gorm.io/gorm"
)

func GenCaption(db *gorm.DB, uid uint, pics []string) {
	if len(pics) == 0 {
		return
	}

	time.Sleep(3 * time.Second)

	cap := "A stylish individual ready for virtual try-on."

	if err := db.Model(&models.User{}).Where("id = ?", uid).Update("caption", cap).Error; err != nil {
		slog.Error("caption_update_err", "uid", uid, "err", err)
		return
	}

	slog.Info("caption_ok", "uid", uid)
}
