package main

import (
	"api/routes"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
)

func main() {
	client, err := qdrant.NewClient(&qdrant.Config{
		Host: "localhost",
		Port: 6334,
	})

	if err != nil {
		panic(err)
	}

	r := gin.Default()

	r.Use(func(c *gin.Context) {
		c.Set(string("vector"), client)
		c.Next()
	})

	routes.Setup(r)

	r.Run()
}
