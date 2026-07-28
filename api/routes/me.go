package routes

import (
	"api/libs"
	"api/models"
	"api/utils"
	"time"

	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/ulule/limiter/v3"
	"github.com/ulule/limiter/v3/drivers/store/memory"

	"gorm.io/datatypes"
	"gorm.io/gorm"
)

var picsUpdateLimiter *limiter.Limiter

func init() {
	picsUpdateLimiter = limiter.New(memory.NewStore(), limiter.Rate{
		Period: 24 * time.Hour,
		Limit:  1,
	})
}

func getUserStats(db *gorm.DB, uid uint) *models.UserStats {
	var stats models.UserStats
	db.Raw(`
		SELECT
			(SELECT COUNT(*) FROM events WHERE user_id = ? AND action = 'like') as likes,
			(SELECT COUNT(*) FROM comments WHERE user_id = ?) as comments
	`, uid, uid).Scan(&stats)
	return &stats
}

func Me(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	user.Stats = getUserStats(db, user.ID)
	displayGender := user.Gender

	ctx.JSON(http.StatusOK, gin.H{
		"ID":        user.ID,
		"Name":      user.Name,
		"Email":     user.Email,
		"Role":      user.Role,
		"Age":       user.Age,
		"Gender":    displayGender,
		"Currency":  user.Currency,
		"Notify":    user.Notify,
		"Verified":  user.Verified,
		"Avatar":    user.Avatar,
		"Pics":      user.Pics,
		"Stats":     user.Stats,
		"CreatedAt": user.CreatedAt,
		"UpdatedAt": user.UpdatedAt,
	})
}

func UpdateMe(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}
	var in struct {
		Name     string   `json:"name"`
		Age      uint8    `json:"age"`
		Gender   string   `json:"gender"`
		Currency string   `json:"currency"`
		Notify   *bool    `json:"notify"`
		Avatar   string   `json:"avatar"`
		Pics     []string `json:"pics"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	if in.Name != "" {
		user.Name = in.Name
	}
	if in.Age != 0 {
		user.Age = in.Age
	}
	if in.Gender != "" {
		gender := utils.NormalizeGender(in.Gender)
		if gender == "" {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid gender value"})
			return
		}
		user.Gender = gender
	}
	if in.Currency != "" {
		user.Currency = in.Currency
	}
	if in.Notify != nil {
		user.Notify = *in.Notify
	}
	if in.Avatar != "" {
		user.Avatar = in.Avatar
	}
	changed := false
	if len(in.Pics) > 0 {
		b, _ := json.Marshal(in.Pics)
		if string(user.Pics) != string(b) {
			key := "pics_update_" + strconv.FormatUint(uint64(user.ID), 10)
			limitCtx, err := picsUpdateLimiter.Get(ctx, key)
			if err == nil && limitCtx.Reached {
				ctx.JSON(http.StatusTooManyRequests, gin.H{"error": "reference photo can only be updated once per 24 hours"})
				return
			}
			user.Pics = datatypes.JSON(b)
			changed = true
		}
	} else if in.Pics != nil && len(in.Pics) == 0 {
		user.Pics = datatypes.JSON("[]")
	}

	if err := db.Save(&user).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update profile"})
		return
	}

	if changed {
		go libs.GenCaption(db, user.ID, in.Pics)
	}

	user.Stats = getUserStats(db, user.ID)

	ctx.JSON(http.StatusOK, gin.H{
		"ID":        user.ID,
		"Name":      user.Name,
		"Email":     user.Email,
		"Role":      user.Role,
		"Age":       user.Age,
		"Gender":    user.Gender,
		"Currency":  user.Currency,
		"Notify":    user.Notify,
		"Verified":  user.Verified,
		"Avatar":    user.Avatar,
		"Pics":      user.Pics,
		"Stats":     user.Stats,
		"CreatedAt": user.CreatedAt,
		"UpdatedAt": user.UpdatedAt,
	})
}

func UpdatePushToken(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	uid, ok := utils.GetUID(ctx)
	if !ok {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var in struct {
		PushToken string `json:"pushToken" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	if err := db.Model(&models.User{}).Where("id = ?", uid).Update("push_token", in.PushToken).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update push token"})
		return
	}
	ctx.JSON(http.StatusOK, gin.H{"message": "push token updated"})
}

func DeleteMe(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	uid, ok := ctx.Get("uid")
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	uidStr := uid.(string)
	uidInt, err := strconv.ParseUint(uidStr, 10, 64)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	err = db.Transaction(func(tx *gorm.DB) error {
		updates := map[string]any{
			"name":       "Deleted User",
			"email":      "deleted_" + strconv.FormatUint(uidInt, 10) + "@tokio.invalid",
			"password":   "",
			"avatar":     "",
			"pics":       datatypes.JSON([]byte("[]")),
			"push_token": "",
			"verified":   false,
		}
		if err := tx.Model(&models.User{}).Where("id = ?", uidInt).Updates(updates).Error; err != nil {
			return err
		}

		if err := tx.Where("user_id = ?", uidInt).Delete(&models.Session{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", uidInt).Delete(&models.VerificationToken{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", uidInt).Delete(&models.PasswordResetToken{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", uidInt).Delete(&models.PriceAlert{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", uidInt).Delete(&models.WardrobeItem{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", uidInt).Delete(&models.Event{}).Error; err != nil {
			return err
		}

		return tx.Delete(&models.User{}, uidInt).Error
	})

	if err != nil {
		slog.Error("Account deletion failed", "error", err, "uid", uid)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete account"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "account deleted successfully"})
}
