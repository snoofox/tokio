package middleware

import (
	"api/libs"
	"net/http"

	"github.com/gin-gonic/gin"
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
	ctx.Set("role", claims.Role)
	ctx.Set("verified", claims.Verified)
	ctx.Next()
}

func RequireVerify(ctx *gin.Context) {
	v, ok := ctx.Get("verified")
	if !ok {
		ctx.Header("WWW-Authenticate", `Bearer error="insufficient_scope"`)
		ctx.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "email not verified"})
		return
	}
	verified, ok := v.(bool)
	if !ok || !verified {
		ctx.Header("WWW-Authenticate", `Bearer error="insufficient_scope"`)
		ctx.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "email not verified"})
		return
	}
	ctx.Next()
}
