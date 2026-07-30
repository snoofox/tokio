package routes

import (
	"api/libs"
	"api/models"
	"api/utils"
	"crypto/sha256"
	"encoding/hex"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)
func Login(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var in struct {
		Email    string `json:"email" binding:"required,email"`
		Password string `json:"password" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	var user models.User
	if err := db.Where("email = ?", in.Email).First(&user).Error; err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid credentials"})
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(in.Password)); err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid credentials"})
		return
	}
	access, refresh, err := libs.GetJwt(&user)
	if err != nil {
		slog.Error("jwt_gen_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
		return
	}

	ua := ctx.Request.UserAgent()
	if err := libs.CreateSession(db, user.ID, refresh, ua); err != nil {
		slog.Error("session_create_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "session failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"access": access, "refresh": refresh})
}

func Register(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var in struct {
		Name     string `json:"name" binding:"required,min=2,max=30"`
		Email    string `json:"email" binding:"required,email"`
		Password string `json:"password" binding:"required,min=8"`
		Age      uint8  `json:"age" binding:"required,min=13,max=120"`
		Gender   string `json:"gender" binding:"required"`
		Currency string `json:"currency" binding:"required"`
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
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	gender := utils.NormalizeGender(in.Gender)
	if gender == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid gender value"})
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		slog.Error("hash_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "hash failed"})
		return
	}
	user := &models.User{
		Name:     in.Name,
		Email:    in.Email,
		Password: string(hash),
		Provider: "email",
		Age:      in.Age,
		Gender:   gender,
		Currency: in.Currency,
	}
	tx := db.Begin()
	defer tx.Rollback()

	if err := tx.Create(user).Error; err != nil {
		if strings.Contains(err.Error(), "UNIQUE constraint") || strings.Contains(err.Error(), "duplicate key value") {
			ctx.JSON(http.StatusConflict, gin.H{"error": "email already registered"})
			return
		}
		slog.Error("user_create_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db failed"})
		return
	}
	access, refresh, err := libs.GetJwt(user)
	if err != nil {
		slog.Error("jwt_gen_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
		return
	}

	ua := ctx.Request.UserAgent()
	if err := libs.CreateSession(tx, user.ID, refresh, ua); err != nil {
		slog.Error("session_create_err", "err", err)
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
		slog.Error("tx_commit_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "transaction failed"})
		return
	}

	ctx.JSON(http.StatusCreated, gin.H{"access": access, "refresh": refresh})
}

func Refresh(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in struct {
		Refresh string `json:"refresh" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}

	parts := strings.Split(in.Refresh, ".")
	if len(parts) != 2 {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token format"})
		return
	}
	userID := parts[0]

	var sessions []models.Session
	if err := db.Where("user_id = ? AND expires_at > NOW()", userID).Find(&sessions).Error; err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
		return
	}

	h := sha256.Sum256([]byte(in.Refresh))
	incoming := hex.EncodeToString(h[:])

	var matched *models.Session
	for i := range sessions {
		if sessions[i].RefreshToken == incoming {
			matched = &sessions[i]
			break
		}
	}
	if matched == nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
		return
	}

	var user models.User
	if err := db.First(&user, userID).Error; err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
		return
	}

	access, refresh, err := libs.GetJwt(&user)
	if err != nil {
		slog.Error("access_tok_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
		return
	}

	newH := sha256.Sum256([]byte(refresh))
	matched.RefreshToken = hex.EncodeToString(newH[:])
	matched.ExpiresAt = time.Now().Add(90 * 24 * time.Hour)
	if err := db.Save(matched).Error; err != nil {
		slog.Error("session_update_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update session"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"access": access, "refresh": refresh})
}

func Logout(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var in struct {
		Refresh string `json:"refresh" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	h := sha256.Sum256([]byte(in.Refresh))
	hash := hex.EncodeToString(h[:])
	db.Unscoped().Where("refresh_token = ?", hash).Delete(&models.Session{})
	ctx.JSON(http.StatusOK, gin.H{"message": "logged out"})
}
