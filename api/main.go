package main

import (
	"api/db"
	"api/middleware"
	"api/routes"
	"log/slog"
	"os"
	"strconv"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"github.com/qdrant/go-client/qdrant"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	if os.Getenv("APP_ENV") == "dev" {
		slog.Info("Development mode: loading .env files")
		err := godotenv.Load("../.env")
		if err != nil {
			slog.Info("Root .env not found, trying local .env")
			err = godotenv.Load()
			if err != nil {
				slog.Info(".env file not found, using system environment variables")
			}
		}
	} else {
		slog.Info("Non-dev mode: skipping .env loading")
	}

	r := gin.Default()

	database := db.GetDB()

	qdrantUri := os.Getenv("QDRANT_URL")
	qdrantKey := os.Getenv("QDRANT_API_KEY")
	portStr := os.Getenv("QDRANT_PORT")
	httpsStr := os.Getenv("QDRANT_HTTPS")

	if qdrantUri == "" || qdrantKey == "" || portStr == "" || httpsStr == "" {
		slog.Error("Missing Qdrant environment variables (URL, API_KEY, PORT, HTTPS)")
		os.Exit(1)
	}

	useTLS, err := strconv.ParseBool(httpsStr)
	if err != nil {
		slog.Error("Invalid QDRANT_HTTPS value", "error", err)
		os.Exit(1)
	}

	port, err := strconv.Atoi(portStr)
	if err != nil {
		slog.Error("Invalid QDRANT_PORT", "error", err)
		os.Exit(1)
	}

	client, err := qdrant.NewClient(&qdrant.Config{
		Host:                   qdrantUri,
		Port:                   port,
		APIKey:                 qdrantKey,
		UseTLS:                 useTLS,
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
	r.Use(middleware.RateLimitMiddleware())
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
		auth.DELETE("/me", middleware.AuthMiddleware, func(c *gin.Context) {
			c.Set("vector", client)
			routes.DeleteMe(c)
		})
	}
	r.GET("/regions", routes.GetRegions)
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

	// Subscription routes
		protected.GET("/plans", routes.GetSubscriptionPlans)
		protected.GET("/subscription", routes.GetUserSubscription)
		protected.POST("/subscription/verify", routes.VerifyAndRecordSubscription)
	}

	portRun := os.Getenv("PORT")
	if portRun == "" {
		slog.Error("PORT environment variable is not set")
		os.Exit(1)
	}
	r.Run(":" + portRun)
}
