package routes

import (
	"github.com/gin-gonic/gin"
)

func Setup(r *gin.Engine) {
	r.GET("/", Ping)
	r.GET("/feed", Feed)
}
