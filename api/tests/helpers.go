package tests

import (
	"api/models"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

var (
	jwtSecret       = []byte("test-secret-key-for-testing")
	testDB          *gorm.DB
	router          *gin.Engine
	protectedRouter *gin.Engine
)

type Claims struct {
	UserID string `json:"uid"`
	jwt.RegisteredClaims
}

func getTestJwt(userID uint) (access, refresh string, err error) {
	now := time.Now()
	uid := strconv.FormatUint(uint64(userID), 10)

	acc := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(60 * time.Minute)),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    "tokio",
		},
	})
	ref := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(90 * 24 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    "tokio",
		},
	})

	access, err = acc.SignedString(jwtSecret)
	if err != nil {
		return "", "", err
	}
	refresh, err = ref.SignedString(jwtSecret)
	if err != nil {
		return "", "", err
	}
	return access, refresh, nil
}

func parseTestJwt(tok string) (*Claims, error) {
	claims := &Claims{}
	t, err := jwt.ParseWithClaims(tok, claims, func(t *jwt.Token) (any, error) {
		return jwtSecret, nil
	})
	if err != nil || !t.Valid {
		return nil, err
	}
	return claims, nil
}

func getAccessToken(uid string) (string, error) {
	now := time.Now()
	acc := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(60 * time.Minute)),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    "tokio",
		},
	})
	return acc.SignedString(jwtSecret)
}

func getDB(c *gin.Context) *gorm.DB {
	return c.MustGet("db").(*gorm.DB)
}

func loginHandler(c *gin.Context) {
	db := getDB(c)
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
	access, refresh, err := getTestJwt(user.ID)
	if err != nil {
		c.JSON(500, gin.H{"error": "token failed"})
		return
	}
	c.JSON(200, gin.H{"access": access, "refresh": refresh})
}

func registerHandler(c *gin.Context) {
	db := getDB(c)

	var in struct {
		Name     string   `json:"name" binding:"required,min=2,max=30"`
		Email    string   `json:"email" binding:"required,email"`
		Password string   `json:"password" binding:"required,min=8"`
		Age      uint8    `json:"age" binding:"required,min=13,max=120"`
		Gender   string   `json:"gender" binding:"required,oneof=male female other"`
		Pics     []string `json:"pics" binding:"required,min=1,max=5"`
		Pref     string   `json:"pref"`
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

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(500, gin.H{"error": "hash failed"})
		return
	}

	picsJSON, err := json.Marshal(in.Pics)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid pics format"})
		return
	}

	var prefJSON models.JSONB
	if in.Pref != "" {
		prefData, err := json.Marshal(map[string]string{"preferences": in.Pref})
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid pref format"})
			return
		}
		prefJSON = models.JSONB(prefData)
	} else {
		prefJSON = models.JSONB("{}")
	}

	user := &models.User{
		Name:     in.Name,
		Email:    in.Email,
		Password: string(hash),
		Age:      in.Age,
		Gender:   in.Gender,
		Pics:     models.JSONB(picsJSON),
		Pref:     prefJSON,
	}

	result := db.Create(user)
	if result.Error != nil {
		if strings.Contains(result.Error.Error(), "UNIQUE constraint") {
			c.JSON(http.StatusConflict, gin.H{"error": "email already registered"})
			return
		}
		c.JSON(500, gin.H{"error": "db failed"})
		return
	}

	access, refresh, err := getTestJwt(user.ID)
	if err != nil {
		c.JSON(500, gin.H{"error": "token failed"})
		return
	}
	c.JSON(201, gin.H{"access": access, "refresh": refresh})
}

func refreshHandler(c *gin.Context) {
	var in struct {
		Refresh string `json:"refresh" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	claims, err := parseTestJwt(in.Refresh)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
		return
	}
	access, err := getAccessToken(claims.UserID)
	if err != nil {
		c.JSON(500, gin.H{"error": "token failed"})
		return
	}
	c.JSON(200, gin.H{"access": access})
}

func setupProtectedRouter() *gin.Engine {
	r := gin.New()
	r.Use(func(c *gin.Context) {
		c.Set("db", testDB)
		c.Next()
	})

	r.Use(authMiddleware)

	r.GET("/product/:id", productDetailsHandler)
	r.GET("/feed", feedHandler)

	return r
}

func authMiddleware(c *gin.Context) {
	tok := c.GetHeader("Authorization")
	if len(tok) > 7 && tok[:7] == "Bearer " {
		tok = tok[7:]
	}
	claims, err := parseTestJwt(tok)
	if err != nil {
		c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
		return
	}
	c.Set("uid", claims.UserID)
	c.Next()
}

func productDetailsHandler(c *gin.Context) {
	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	db := d.(*gorm.DB)

	productID := c.Param("id")
	pid, err := strconv.ParseUint(productID, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid product id"})
		return
	}

	var p models.Product
	if err := db.First(&p, pid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "product not found"})
		return
	}

	uidStr, _ := c.Get("uid")
	uid, _ := strconv.ParseUint(uidStr.(string), 10, 32)

	var e models.Event
	userAction := ""
	if err := db.Where("user_id = ? AND product_id = ?", uid, pid).First(&e).Error; err == nil {
		userAction = e.Action
	}

	var b models.Bookmark
	isBookmarked := false
	if err := db.Where("user_id = ? AND product_id = ?", uid, pid).First(&b).Error; err == nil {
		isBookmarked = true
	}

	c.JSON(http.StatusOK, gin.H{
		"product":       p,
		"user_action":   userAction,
		"is_bookmarked": isBookmarked,
	})
}

func feedHandler(c *gin.Context) {
	_, ok := c.Get("vector")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "vector db not found"})
		return
	}

	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "db not found"})
		return
	}
	_, ok = d.(*gorm.DB)
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"message": "invalid db type"})
		return
	}

	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "page must be a positive integer"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"page":     page,
		"products": []any{},
		"next":     false,
	})
}

func createExpiredToken(userID uint) string {
	now := time.Now()
	uid := strconv.FormatUint(uint64(userID), 10)
	expiredToken := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(-1 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(now.Add(-2 * time.Hour)),
			Issuer:    "tokio",
		},
	})
	tokenString, _ := expiredToken.SignedString(jwtSecret)
	return tokenString
}
