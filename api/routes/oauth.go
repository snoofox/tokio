package routes

import (
	"api/config"
	"api/libs"
	"api/models"
	"api/utils"
	"crypto/rand"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"google.golang.org/api/idtoken"
	"gorm.io/gorm"
)

func OAuthCallback(ctx *gin.Context) {
	provider := ctx.Param("provider")
	if provider != "google" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "unsupported provider"})
		return
	}

	var in struct {
		Token  string  `json:"token" binding:"required"`
		Age    *uint8  `json:"age"`
		Gender *string `json:"gender"`
		Currency *string `json:"currency"`
	}

	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}

	payload, err := idtoken.Validate(ctx, in.Token, config.Get().GoogleClientID)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
		return
	}

	email, _ := payload.Claims["email"].(string)
	name, _ := payload.Claims["name"].(string)
	if email == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "could not retrieve email"})
		return
	}

	emailVerified, _ := payload.Claims["email_verified"].(bool)
	if !emailVerified {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "google email is not verified"})
		return
	}

	db := ctx.MustGet("db").(*gorm.DB)
	var user models.User
	if err := db.Where("email = ?", email).First(&user).Error; err == nil {
		if !user.Verified {
			b := make([]byte, 16)
			rand.Read(b)
			hash, _ := bcrypt.GenerateFromPassword(b, bcrypt.DefaultCost)
			user.Verified = true
			user.Password = string(hash)
			if err := db.Model(&user).Updates(map[string]any{
				"verified": true,
				"password": string(hash),
			}).Error; err != nil {
				ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to secure account"})
				return
			}

			// Invalidate any active sessions the unverified attacker might hold
			db.Where("user_id = ?", user.ID).Delete(&models.Session{})
		}

		access, refresh, err := libs.GetJwt(&user)
		if err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
			return
		}

		ua := ctx.Request.UserAgent()
		if err := libs.CreateSession(db, user.ID, refresh, ua); err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "session failed"})
			return
		}

		ctx.JSON(http.StatusOK, gin.H{"access": access, "refresh": refresh})
		return
	}

	if in.Age == nil || in.Gender == nil || in.Currency == nil {
		ctx.JSON(http.StatusUnprocessableEntity, gin.H{
			"error":   "registration_required",
			"message": "User does not exist, additional demographic information is required.",
			"email":   email,
		})
		return
	}

	if *in.Age < 13 || *in.Age > 120 {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "age must be between 13 and 120"})
		return
	}
	gender := utils.NormalizeGender(*in.Gender)
	if gender == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid gender value"})
		return
	}

	if name == "" {
		name = "Anon"
	}

	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "internal error generating secure hash"})
		return
	}
	hash, _ := bcrypt.GenerateFromPassword(b, bcrypt.DefaultCost)

	user = models.User{
		Name:     name,
		Email:    email,
		Password: string(hash),
		Provider: provider,
		Age:      *in.Age,
		Gender:   gender,
		Currency: *in.Currency,
		Verified: true,
	}

	tx := db.Begin()
	defer tx.Rollback()

	if err := tx.Create(&user).Error; err != nil {
		slog.Error("oauth_create_user_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db failed"})
		return
	}

	access, refresh, err := libs.GetJwt(&user)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
		return
	}

	ua := ctx.Request.UserAgent()
	if err := libs.CreateSession(tx, user.ID, refresh, ua); err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "session failed"})
		return
	}

	var s models.Setting
	signupCredits := 0.0
	if err := tx.Where("key = ?", "signup_credits").First(&s).Error; err == nil {
		if n, err := strconv.ParseFloat(s.Value, 64); err == nil && n >= 0 {
			signupCredits = n
		}
	}

	if signupCredits > 0 {
		if err := libs.Grant(tx, user.ID, signupCredits, "grant", "signup_bonus"); err != nil {
			slog.Error("signup_grant_err", "err", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "wallet setup failed"})
			return
		}
	}

	if err := tx.Commit().Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "transaction failed"})
		return
	}

	ctx.JSON(http.StatusCreated, gin.H{"access": access, "refresh": refresh})
}
