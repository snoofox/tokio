package middleware

import (
	"api/util"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func AuthMiddleware(c *gin.Context) {
	tok := c.GetHeader("Authorization")
	if tok == "" {
		c.Header("WWW-Authenticate", `Bearer error="invalid_token"`)
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "missing token"})
		return
	}
	if len(tok) > 7 && tok[:7] == "Bearer " {
		tok = tok[7:]
	}
	if tok == "" {
		c.Header("WWW-Authenticate", `Bearer error="invalid_token"`)
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid token format"})
		return
	}
	claims, err := util.ParseJwt(tok)
	if err != nil {
		c.Header("WWW-Authenticate", `Bearer error="invalid_token"`)
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	c.Set("uid", claims.UserID)
	c.Next()
}

func AdminMiddleware(c *gin.Context) {
	uid, exists := c.Get("uid")
	if !exists {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	d, ok := c.Get("db")
	if !ok {
		c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "db not in context"})
		return
	}
	db := d.(*gorm.DB)

	var role string
	err := db.Table("users").Select("role").Where("id = ?", uid).Scan(&role).Error
	if err != nil {
		c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "failed to check user role"})
		return
	}

	if role != "admin" {
		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "admin access required"})
		return
	}

	c.Next()
}
