package middleware

import (
	"api/util"
	"log/slog"

	"github.com/gin-gonic/gin"
)

func AuthMiddleware(c *gin.Context) {
	tok := c.GetHeader("Authorization")
	if len(tok) > 7 && tok[:7] == "Bearer " {
		tok = tok[7:]
	}
	claims, err := util.ParseJwt(tok)
	if err != nil {
		slog.Warn("Unauthorized access attempt", "error", err)
		c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
		return
	}
	c.Set("uid", claims.UserID)
	c.Next()
}
