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
	"github.com/go-playground/validator/v10"
	"golang.org/x/crypto/bcrypt"
	"google.golang.org/api/idtoken"
	"gorm.io/gorm"
)

func OAuthLogin(ctx *gin.Context) {
	provider := ctx.Param("provider")
	if provider != "google" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "unsupported provider"})
		return
	}

	var in struct {
		Token string `json:"token" binding:"required"`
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
	if err := db.Where("email = ?", email).First(&user).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found, please register", "email": email})
		return
	}

	if !user.Verified {
		b := make([]byte, 16)
		rand.Read(b)
		hash, _ := bcrypt.GenerateFromPassword(b, bcrypt.DefaultCost)
		user.Verified = true
		user.Password = string(hash)
		if err := db.Model(&user).Updates(map[string]interface{}{
			"verified": true,
			"password": string(hash),
		}).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to secure account"})
			return
		}
	}

	access, refresh, err := libs.GetJwt(strconv.FormatInt(int64(user.ID), 10), user.Role)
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
}

func OAuthRegister(ctx *gin.Context) {
	provider := ctx.Param("provider")
	if provider != "google" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "unsupported provider"})
		return
	}

	var in struct {
		Token  string `json:"token" binding:"required"`
		Age    uint8  `json:"age" binding:"required,min=13,max=120"`
		Gender string `json:"gender" binding:"required"`
		Region string `json:"region" binding:"required"`
	}

	if err := ctx.ShouldBindJSON(&in); err != nil {
		if errs, ok := err.(validator.ValidationErrors); ok {
			out := make(map[string]string, len(errs))
			for _, e := range errs {
				out[e.Field()] = e.Tag()
			}
			ctx.JSON(http.StatusBadRequest, gin.H{"errors": out})
			return
		}
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}

	gender := utils.NormalizeGender(in.Gender)
	if gender == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid gender value"})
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

	var existing models.User
	if err := db.Where("email = ?", email).First(&existing).Error; err == nil {
		if !existing.Verified {
			b := make([]byte, 16)
			rand.Read(b)
			hash, _ := bcrypt.GenerateFromPassword(b, bcrypt.DefaultCost)
			existing.Verified = true
			existing.Password = string(hash)
			if err := db.Model(&existing).Updates(map[string]any{
				"verified": true,
				"password": string(hash),
			}).Error; err != nil {
				ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to secure account"})
				return
			}
		}

		access, refresh, err := libs.GetJwt(strconv.FormatInt(int64(existing.ID), 10), existing.Role)
		if err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
			return
		}

		ua := ctx.Request.UserAgent()
		if err := libs.CreateSession(db, existing.ID, refresh, ua); err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "session failed"})
			return
		}

		ctx.JSON(http.StatusOK, gin.H{"access": access, "refresh": refresh})
		return
	}

	if name == "" {
		name = "User"
	}

	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "internal error generating secure hash"})
		return
	}
	hash, _ := bcrypt.GenerateFromPassword(b, bcrypt.DefaultCost)

	user := models.User{
		Name:     name,
		Email:    email,
		Password: string(hash),
		Provider: provider,
		Age:      in.Age,
		Gender:   gender,
		Region:   in.Region,
		Verified: true,
	}

	tx := db.Begin()
	defer tx.Rollback()

	if err := tx.Create(&user).Error; err != nil {
		slog.Error("oauth_create_user_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db failed"})
		return
	}

	access, refresh, err := libs.GetJwt(strconv.FormatInt(int64(user.ID), 10), user.Role)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
		return
	}

	ua := ctx.Request.UserAgent()
	if err := libs.CreateSession(tx, user.ID, refresh, ua); err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "session failed"})
		return
	}

	if err := tx.Commit().Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "transaction failed"})
		return
	}

	ctx.JSON(http.StatusCreated, gin.H{"access": access, "refresh": refresh})
}
