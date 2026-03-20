package routes

import (
	"api/models"
	"api/util"
	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
	"github.com/qdrant/go-client/qdrant"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

func Login(c *gin.Context) {
	db := util.GetDB(c)
	var in struct {
		Email    string `json:"email" binding:"required,email"`
		Password string `json:"password" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	var user models.User
	if err := db.Where("email = ?", in.Email).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid credentials"})
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(in.Password)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid credentials"})
		return
	}
	access, refresh, err := util.GetJwt(strconv.FormatInt(int64(user.ID), 10))
	if err != nil {
		slog.Error("Token generation failed", "error", err)
		c.JSON(500, gin.H{"error": "token failed"})
		return
	}
	c.JSON(200, gin.H{
		"access":  access,
		"refresh": refresh,
		"user": gin.H{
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
			"CreatedAt": user.CreatedAt,
			"UpdatedAt": user.UpdatedAt,
		},
	})
}

func Register(c *gin.Context) {
	db := util.GetDB(c)
	var in struct {
		Name     string   `json:"name" binding:"required,min=2,max=30"`
		Email    string   `json:"email" binding:"required,email"`
		Password string   `json:"password" binding:"required,min=8"`
		Age      uint8    `json:"age" binding:"required,min=13,max=120"`
		Gender   string   `json:"gender" binding:"required"`
		Region   string   `json:"region" binding:"required"`
		Pics     []string `json:"pics" binding:"required,min=1,max=5"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		if errs, ok := err.(validator.ValidationErrors); ok {
			out := make(map[string]string, len(errs))
			for _, e := range errs {
				out[e.Field()] = e.Tag()
			}
			c.JSON(http.StatusBadRequest, gin.H{"errors": out})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	gender := util.NormalizeGender(in.Gender)
	if gender == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid gender value"})
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		slog.Error("Password hash failed", "error", err)
		c.JSON(500, gin.H{"error": "hash failed"})
		return
	}
	picsJSON, err := json.Marshal(in.Pics)
	if err != nil {
		slog.Error("Pics marshaling failed", "error", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid pics format"})
		return
	}
	user := &models.User{
		Name:     in.Name,
		Email:    in.Email,
		Password: string(hash),
		Age:      in.Age,
		Gender:   gender,
		Region:   in.Region,
		Pics:     datatypes.JSON(picsJSON),
	}
	result := db.Create(user)
	if result.Error != nil {
		if strings.Contains(result.Error.Error(), "UNIQUE constraint") || strings.Contains(result.Error.Error(), "duplicate key value") {
			c.JSON(http.StatusConflict, gin.H{"error": "email already registered"})
			return
		}
		slog.Error("User creation failed", "error", result.Error)
		c.JSON(500, gin.H{"error": "db failed"})
		return
	}
	access, refresh, err := util.GetJwt(strconv.FormatInt(int64(user.ID), 10))
	if err != nil {
		slog.Error("Token generation failed during register", "error", err)
		c.JSON(500, gin.H{"error": "token failed"})
		return
	}
	c.JSON(201, gin.H{"access": access, "refresh": refresh, "user": gin.H{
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
		"CreatedAt": user.CreatedAt,
		"UpdatedAt": user.UpdatedAt,
	}})
}

func Refresh(c *gin.Context) {
	var in struct {
		Refresh string `json:"refresh" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	claims, err := util.ParseJwt(in.Refresh)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
		return
	}
	access, err := util.GetAccessToken(claims.UserID)
	if err != nil {
		slog.Error("Access token generation failed", "error", err)
		c.JSON(500, gin.H{"error": "token failed"})
		return
	}
	c.JSON(200, gin.H{"access": access})
}

func Me(c *gin.Context) {
	db := util.GetDB(c)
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
	var stats models.UserStats
	db.Model(&models.Event{}).Where("user_id = ? AND action = ?", user.ID, "like").Count(&stats.Likes)
	db.Model(&models.Review{}).Where("user_id = ?", user.ID).Count(&stats.Reviews)
	db.Model(&models.Bookmark{}).Where("user_id = ?", user.ID).Count(&stats.Saved)
	user.Stats = &stats

	// Convert gender back to display format
	displayGender := util.DenormalizeGender(user.Gender)

	c.JSON(200, gin.H{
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
	db := util.GetDB(c)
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

	var stats models.UserStats
	db.Model(&models.Event{}).Where("user_id = ? AND action = ?", user.ID, "like").Count(&stats.Likes)
	db.Model(&models.Review{}).Where("user_id = ?", user.ID).Count(&stats.Reviews)
	db.Model(&models.Bookmark{}).Where("user_id = ?", user.ID).Count(&stats.Saved)
	user.Stats = &stats

	c.JSON(200, gin.H{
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
	db := util.GetDB(c)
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
	c.JSON(200, gin.H{"message": "push token updated"})
}

func DeleteMe(c *gin.Context) {
	db := util.GetDB(c)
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
