package routes

import (
	"api/models"
	"api/util"

	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"

	"gorm.io/datatypes"
	"gorm.io/gorm"
)

func getUserStats(db *gorm.DB, uid uint) *models.UserStats {
	var stats models.UserStats
	db.Model(&models.Event{}).Where("user_id = ? AND action = ?", uid, "like").Count(&stats.Likes)
	db.Model(&models.Review{}).Where("user_id = ?", uid).Count(&stats.Reviews)
	db.Model(&models.Bookmark{}).Where("user_id = ?", uid).Count(&stats.Saved)
	return &stats
}

func Me(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	uid, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	user.Stats = getUserStats(db, user.ID)
	displayGender := util.DenormalizeGender(user.Gender)

	c.JSON(http.StatusOK, gin.H{
		"ID":        user.ID,
		"Name":      user.Name,
		"Email":     user.Email,
		"Role":      user.Role,
		"Age":       user.Age,
		"Gender":    displayGender,
		"Region":    user.Region,
		"Notify":    user.Notify,
		"Verified":  user.Verified,
		"Avatar":    user.Avatar,
		"Pics":      user.Pics,
		"Stats":     user.Stats,
		"CreatedAt": user.CreatedAt,
		"UpdatedAt": user.UpdatedAt,
	})
}

func UpdateMe(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	uid, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}
	var in struct {
		Name   string   `json:"name"`
		Age    uint8    `json:"age"`
		Gender string   `json:"gender"`
		Region string   `json:"region"`
		Notify *bool    `json:"notify"`
		Avatar string   `json:"avatar"`
		Pics   []string `json:"pics"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	if in.Name != "" {
		user.Name = in.Name
	}
	if in.Age != 0 {
		user.Age = in.Age
	}
	if in.Gender != "" {
		gender := util.NormalizeGender(in.Gender)
		if gender == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid gender value"})
			return
		}
		user.Gender = gender
	}
	if in.Region != "" {
		user.Region = in.Region
	}
	if in.Notify != nil {
		user.Notify = *in.Notify
	}
	if in.Avatar != "" {
		user.Avatar = in.Avatar
	}
	if len(in.Pics) > 0 {
		picsJSON, _ := json.Marshal(in.Pics)
		user.Pics = datatypes.JSON(picsJSON)
	} else if in.Pics != nil && len(in.Pics) == 0 {
		user.Pics = datatypes.JSON("[]")
	}

	if err := db.Save(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update profile"})
		return
	}

	user.Stats = getUserStats(db, user.ID)

	c.JSON(http.StatusOK, gin.H{
		"ID":        user.ID,
		"Name":      user.Name,
		"Email":     user.Email,
		"Role":      user.Role,
		"Age":       user.Age,
		"Gender":    util.DenormalizeGender(user.Gender),
		"Region":    user.Region,
		"Notify":    user.Notify,
		"Verified":  user.Verified,
		"Avatar":    user.Avatar,
		"Pics":      user.Pics,
		"Stats":     user.Stats,
		"CreatedAt": user.CreatedAt,
		"UpdatedAt": user.UpdatedAt,
	})
}

func UpdatePushToken(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	uid, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	var in struct {
		PushToken string `json:"pushToken" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	if err := db.Model(&models.User{}).Where("id = ?", uid).Update("push_token", in.PushToken).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update push token"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "push token updated"})
}

func DeleteMe(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	uid, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	uidStr := uid.(string)
	uidInt, err := strconv.ParseUint(uidStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	if v, ok := c.Get("vector"); ok {
		if q, ok := v.(*qdrant.Client); ok {
			ctx := c.Request.Context()
			_, err := q.Delete(ctx, &qdrant.DeletePoints{
				CollectionName: "users",
				Points:         qdrant.NewPointsSelector(qdrant.NewIDNum(uidInt)),
				Wait:           qdrant.PtrOf(true),
			})
			if err != nil {
				slog.Error("Failed to delete user point from Qdrant", "error", err, "uid", uidInt)
			}
		}
	}

	err = db.Transaction(func(tx *gorm.DB) error {
		tx.Unscoped().Where("user_id = ?", uidInt).Delete(&models.Event{})
		tx.Unscoped().Where("user_id = ?", uidInt).Delete(&models.Bookmark{})
		tx.Unscoped().Where("user_id = ?", uidInt).Delete(&models.WardrobeItem{})
		tx.Unscoped().Where("user_id = ?", uidInt).Delete(&models.Review{})
		tx.Unscoped().Where("user_id = ?", uidInt).Delete(&models.ReviewImage{})
		tx.Unscoped().Where("user_id = ?", uidInt).Delete(&models.UserFeatureUsage{})
		tx.Unscoped().Where("user_id = ?", uidInt).Delete(&models.UserSubscription{})
		tx.Unscoped().Where("user_id = ?", uidInt).Delete(&models.Session{})

		if err := tx.Unscoped().Delete(&models.User{}, uidInt).Error; err != nil {
			return err
		}
		return nil
	})

	if err != nil {
		slog.Error("Account deletion failed", "error", err, "uid", uid)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete account"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "account deleted successfully"})
}
