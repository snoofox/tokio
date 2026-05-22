package middleware

import (
	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
)

func VectorMiddleware(client *qdrant.Client) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		ctx.Set("vector", client)
		ctx.Next()
	}
}
