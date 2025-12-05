package main

import (
	"api/db"
	"api/middleware"
	"api/routes"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func main() {
	r := gin.Default()
	database := db.GetDB()
	// client, err := qdrant.NewClient(&qdrant.Config{
	// 	Host: "localhost",
	// 	Port: 6334,
	// })
	// if err != nil {
	// 	panic(err)
	// }
	//
	r.Use(cors.Default())
	r.Use(func(c *gin.Context) {
		c.Set("db", database)
		c.Next()
	})

	auth := r.Group("/auth")
	{
		auth.POST("/login", routes.Login)
		auth.POST("/register", routes.Register)
	}

	protected := r.Group("/")
	protected.Use(middleware.AuthMiddleware)
	{
		protected.GET("/", routes.Ping)

		protected.GET("/feed", func(c *gin.Context) {
			// c.Set("vector", client)
			routes.Feed(c)
		})
	}

	r.Run(":8787")
}
