package routes

import (
	"api/models"
	"api/util"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

func Login(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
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
		slog.Error("jwt_gen_err", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
		return
	}

	ua := c.Request.UserAgent()
	if err := util.CreateSession(db, user.ID, refresh, ua); err != nil {
		slog.Error("session_create_err", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "session failed"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"access": access, "refresh": refresh})
}

func Register(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	var in struct {
		Name     string   `json:"name" binding:"required,min=2,max=30"`
		Email    string   `json:"email" binding:"required,email"`
		Password string   `json:"password" binding:"required,min=8"`
		Age      uint8    `json:"age" binding:"required,min=13,max=120"`
		Gender   string   `json:"gender" binding:"required"`
		Region   string   `json:"region" binding:"required"`
		Pics     []string `json:"pics" binding:"required,max=5"`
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
		slog.Error("hash_err", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "hash failed"})
		return
	}
	picsJSON, err := json.Marshal(in.Pics)
	if err != nil {
		slog.Error("pics_marshal_err", "err", err)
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
		slog.Error("user_create_err", "err", result.Error)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db failed"})
		return
	}
	access, refresh, err := util.GetJwt(strconv.FormatInt(int64(user.ID), 10))
	if err != nil {
		slog.Error("jwt_gen_err", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
		return
	}

	ua := c.Request.UserAgent()
	if err := util.CreateSession(db, user.ID, refresh, ua); err != nil {
		slog.Error("session_create_err", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "session failed"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"access": access, "refresh": refresh})
}

func Refresh(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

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

	var sessions []models.Session
	if err := db.Where("user_id = ? AND expires_at > NOW()", claims.UserID).Find(&sessions).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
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
		// could be replay attack, kill all sessions for this user
		// TODO: notify user of suspected replay attack (push/email)
		db.Where("user_id = ?", claims.UserID).Delete(&models.Session{})
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
		return
	}

	access, refresh, err := util.GetJwt(claims.UserID)
	if err != nil {
		slog.Error("access_tok_err", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "token failed"})
		return
	}

	newH := sha256.Sum256([]byte(refresh))
	matched.RefreshToken = hex.EncodeToString(newH[:])
	matched.ExpiresAt = time.Now().Add(90 * 24 * time.Hour)
	db.Save(matched)

	c.JSON(http.StatusOK, gin.H{"access": access, "refresh": refresh})
}

func Logout(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)
	var in struct {
		Refresh string `json:"refresh" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	h := sha256.Sum256([]byte(in.Refresh))
	hash := hex.EncodeToString(h[:])
	db.Unscoped().Where("refresh_token = ?", hash).Delete(&models.Session{})
	c.JSON(http.StatusOK, gin.H{"message": "logged out"})
}
