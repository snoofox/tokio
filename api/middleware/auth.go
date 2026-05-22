package middleware

import (
	"api/libs"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func AuthMiddleware(ctx *gin.Context) {
	tok := ctx.GetHeader("Authorization")
	if tok == "" {
		ctx.Header("WWW-Authenticate", `Bearer error="invalid_token"`)
		ctx.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "missing token"})
		return
	}
	if len(tok) > 7 && tok[:7] == "Bearer " {
		tok = tok[7:]
	}
	if tok == "" {
		ctx.Header("WWW-Authenticate", `Bearer error="invalid_token"`)
		ctx.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid token format"})
		return
	}
	claims, err := libs.ParseJwt(tok)
	if err != nil {
		ctx.Header("WWW-Authenticate", `Bearer error="invalid_token"`)
		ctx.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	ctx.Set("uid", claims.UserID)
	ctx.Next()
}

func AdminMiddleware(ctx *gin.Context) {
	uid, exists := ctx.Get("uid")
	if !exists {
		ctx.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	db := ctx.MustGet("db").(*gorm.DB)

	var role string
	err := db.Table("users").Select("role").Where("id = ?", uid).Scan(&role).Error
	if err != nil {
		ctx.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "failed to check user role"})
		return
	}

	if role != "admin" {
		ctx.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "admin access required"})
		return
	}

	ctx.Next()
}
