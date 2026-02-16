package main

import (
	"api/db"
	"api/middleware"
	"api/routes"
	"fmt"
	"os"
	"strconv"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"github.com/qdrant/go-client/qdrant"
)

func main() {
	fmt.Fprintln(os.Stderr, "=== Starting application ===")

	if os.Getenv("APP_ENV") == "dev" {
		fmt.Fprintln(os.Stderr, "Development mode: loading .env files")
		err := godotenv.Load("../.env")
		if err != nil {
			fmt.Fprintln(os.Stderr, "Root .env not found, trying local .env")
			err = godotenv.Load()
			if err != nil {
				fmt.Fprintln(os.Stderr, ".env file not found, using system environment variables")
			}
		}
	} else {
		fmt.Fprintln(os.Stderr, "Non-dev mode: skipping .env loading")
	}

	qdrantUri := os.Getenv("QDRANT_URL")
	qdrantKey := os.Getenv("QDRANT_API_KEY")
	portStr := os.Getenv("QDRANT_PORT")
	httpsStr := os.Getenv("QDRANT_HTTPS")
	apiPort := os.Getenv("PORT")

	var missing []string
	if qdrantUri == "" {
		missing = append(missing, "QDRANT_URL")
	}
	if qdrantKey == "" {
		missing = append(missing, "QDRANT_API_KEY")
	}
	if portStr == "" {
		missing = append(missing, "QDRANT_PORT")
	}
	if httpsStr == "" {
		missing = append(missing, "QDRANT_HTTPS")
	}
	if apiPort == "" {
		missing = append(missing, "PORT")
	}

	if len(missing) > 0 {
		fmt.Fprintf(os.Stderr, "ERROR: Missing required environment variables: %v\n", missing)
		os.Exit(1)
	}

	fmt.Fprintf(os.Stderr, "Environment variables loaded:\n")
	fmt.Fprintf(os.Stderr, "  QDRANT_URL: %s\n", qdrantUri)
	fmt.Fprintf(os.Stderr, "  QDRANT_PORT: %s\n", portStr)
	fmt.Fprintf(os.Stderr, "  QDRANT_HTTPS: %s\n", httpsStr)
	fmt.Fprintf(os.Stderr, "  PORT: %s\n", apiPort)

	useTLS, err := strconv.ParseBool(httpsStr)
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Invalid QDRANT_HTTPS value '%s' (must be true/false): %v\n", httpsStr, err)
		os.Exit(1)
	}

	port, err := strconv.Atoi(portStr)
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Invalid QDRANT_PORT value '%s' (must be integer): %v\n", portStr, err)
		os.Exit(1)
	}

	fmt.Fprintln(os.Stderr, "Connecting to database...")
	database := db.GetDB()
	fmt.Fprintln(os.Stderr, "Database connected")

	fmt.Fprintln(os.Stderr, "Initializing Qdrant client...")
	client, err := qdrant.NewClient(&qdrant.Config{
		Host:                   qdrantUri,
		Port:                   port,
		APIKey:                 qdrantKey,
		UseTLS:                 useTLS,
		SkipCompatibilityCheck: true,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to initialize Qdrant client: %v\n", err)
		os.Exit(1)
	}
	fmt.Fprintln(os.Stderr, "Qdrant client initialized")

	r := gin.Default()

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
		protected.GET("/plans", routes.GetSubscriptionPlans)
		protected.GET("/subscription", routes.GetUserSubscription)
		protected.POST("/subscription/verify", routes.VerifyAndRecordSubscription)
	}

	fmt.Fprintf(os.Stderr, "Starting server on port %s...\n", apiPort)
	r.Run(":" + apiPort)
}
