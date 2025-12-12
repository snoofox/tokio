package routes

import (
	"api/models"
	"api/util"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
	"golang.org/x/crypto/bcrypt"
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
		c.JSON(500, gin.H{"error": "token failed"})
		return
	}
	c.JSON(200, gin.H{"access": access, "refresh": refresh})
}

func Register(c *gin.Context) {
	db := util.GetDB(c)

	var in struct {
		Name     string `json:"name" binding:"required,min=2,max=30"`
		Email    string `json:"email" binding:"required,email"`
		Password string `json:"password" binding:"required,min=8"`
	}

	if err := c.ShouldBindJSON(&in); err != nil {
		errs := err.(validator.ValidationErrors)
		out := make(map[string]string, len(errs))
		for _, e := range errs {
			out[e.Field()] = e.Tag()
		}
		c.JSON(http.StatusBadRequest, gin.H{"errors": out})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(500, gin.H{"error": "hash failed"})
		return
	}

	user := &models.User{Name: in.Name, Email: in.Email, Password: string(hash)}
	result := db.Create(user)
	if result.Error != nil {
		if strings.Contains(result.Error.Error(), "UNIQUE constraint") {
			c.JSON(http.StatusConflict, gin.H{"error": "email already registered"})
			return
		}
		c.JSON(500, gin.H{"error": "db failed"})
		return
	}

	access, refresh, err := util.GetJwt(strconv.FormatInt(int64(user.ID), 10))
	if err != nil {
		c.JSON(500, gin.H{"error": "token failed"})
		return
	}
	c.JSON(201, gin.H{"access": access, "refresh": refresh})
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
		c.JSON(500, gin.H{"error": "token failed"})
		return
	}
	c.JSON(200, gin.H{"access": access})
}
