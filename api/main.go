package main

import (
	"api/db"
	"api/middleware"
	"api/routes"
	"log/slog"
	"os"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"github.com/qdrant/go-client/qdrant"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	err := godotenv.Load()
	if err != nil {
		slog.Error("Error loading .env file", "error", err)
		os.Exit(1)
	}

	r := gin.Default()
	database := db.GetDB()

	apiKey := os.Getenv("API_KEY")
	client, err := qdrant.NewClient(&qdrant.Config{
		Host:                   "vectors.trytokio.in",
		Port:                   443,
		APIKey:                 apiKey,
		UseTLS:                 true,
		SkipCompatibilityCheck: true,
	})
	if err != nil {
		slog.Error("Failed to initialize Qdrant client", "error", err)
		os.Exit(1)
	}

	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"*"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
		AllowCredentials: true,
	}))

	r.Use(func(c *gin.Context) {
		c.Set("db", database)
		c.Next()
	})

	r.Static("/uploads", "./uploads")

	auth := r.Group("/auth")
	{
		auth.POST("/login", routes.Login)
		auth.POST("/register", routes.Register)
		auth.POST("/refresh", routes.Refresh)
		auth.POST("/upload", routes.Upload)
		auth.GET("/me", middleware.AuthMiddleware, routes.Me)
		auth.PUT("/me", middleware.AuthMiddleware, routes.UpdateMe)
	}

	protected := r.Group("/")
	protected.Use(middleware.AuthMiddleware)
	{
		protected.GET("/", routes.Ping)

		protected.GET("/feed", func(c *gin.Context) {
			c.Set("vector", client)
			routes.Feed(c)
		})

		protected.POST("/event", func(c *gin.Context) {
			c.Set("vector", client)
			routes.Event(c)
		})
		protected.GET("/product/:id", routes.ProductDetails)
		protected.GET("/search", routes.Search)
		protected.POST("/bookmark", routes.ToggleBookmark)
		protected.POST("/comment", routes.AddComment)
		protected.GET("/product/:id/comments", routes.GetComments)
		protected.GET("/api/conversations", routes.GetConversations)
		protected.DELETE("/api/conversations/:id", routes.DeleteConversation)
		protected.GET("/api/chat/history", routes.GetChatHistory)
		protected.DELETE("/api/chat/history", routes.ClearChatHistory)
		protected.POST("/api/chat", routes.Chat)

		protected.GET("/wardrobe", routes.GetWardrobeItems)
		protected.POST("/wardrobe", routes.AddWardrobeItem)
		protected.DELETE("/wardrobe/:id", routes.DeleteWardrobeItem)
	}

	r.Run(":8787")
}
