package main

import (
	"api/config"
	"api/db"
	"api/middleware"
	"api/routes"
	"api/routes/admin"
	"context"
	"fmt"
	"os"

	firebase "firebase.google.com/go/v4"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"github.com/qdrant/go-client/qdrant"
	"google.golang.org/api/option"
)

func main() {
	fmt.Fprintln(os.Stderr, "=== Starting application ===")

	if config.IsDevEnv() {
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

	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: %v\n", err)
		return
	}

	database := db.GetDB()

	creds, err := os.ReadFile(cfg.FirebaseServiceAccountPath)
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to read Firebase service account file: %v\n", err)
		return
	}

	opt := option.WithCredentialsJSON(creds)
	app, err := firebase.NewApp(context.Background(), nil, opt)
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to initialize Firebase app: %v\n", err)
		return
	}

	fcmClient, err := app.Messaging(context.Background())
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to initialize FCM client: %v\n", err)
		return
	}

	client, err := qdrant.NewClient(&qdrant.Config{
		Host:                   cfg.QdrantURL,
		Port:                   cfg.QdrantPort,
		APIKey:                 cfg.QdrantAPIKey,
		UseTLS:                 cfg.QdrantHTTPS,
		SkipCompatibilityCheck: true,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to initialize Qdrant client: %v\n", err)
	}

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
		c.Set("fcm", fcmClient)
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
		auth.PUT("/push-token", middleware.AuthMiddleware, routes.UpdatePushToken)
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
		protected.POST("/api/workflow/start", routes.StartShoppingWorkflow)
		protected.POST("/api/workflow/resume", routes.ResumeShoppingWorkflow)
		protected.GET("/api/workflow/runs/:runId", routes.GetShoppingWorkflowResult)
		protected.POST("/api/workflow/runs", routes.CreateShoppingWorkflowRun)
		protected.POST("/api/workflow/stream", routes.StreamShoppingWorkflow)
		protected.GET("/wardrobe", routes.GetWardrobeItems)
		protected.POST("/wardrobe", routes.AddWardrobeItem)
		protected.DELETE("/wardrobe/:id", routes.DeleteWardrobeItem)
		protected.GET("/plans", routes.GetSubscriptionPlans)
		protected.GET("/subscription", routes.GetUserSubscription)
		protected.POST("/subscription/verify", routes.VerifyAndRecordSubscription)
	}

	adminAPI := r.Group("/admin")
	adminAPI.Use(middleware.AuthMiddleware)
	adminAPI.Use(middleware.AdminMiddleware)
	{
		adminAPI.GET("/products", admin.GetProducts)
		adminAPI.POST("/products", admin.CreateProduct)
		adminAPI.POST("/products/sync", admin.SyncProducts)
		adminAPI.PUT("/products/:id", admin.UpdateProduct)
		adminAPI.DELETE("/products/:id", admin.DeleteProduct)

		adminAPI.GET("/users", admin.GetUsers)
		adminAPI.GET("/users/:id", admin.GetUser)
		adminAPI.PATCH("/users/:id", admin.UpdateUser)
		adminAPI.DELETE("/users/:id", admin.DeleteUser)

		adminAPI.GET("/regions", admin.GetRegions)
		adminAPI.POST("/regions", admin.CreateRegion)
		adminAPI.PATCH("/regions/:id", admin.UpdateRegion)
		adminAPI.DELETE("/regions/:id", admin.DeleteRegion)

		adminAPI.GET("/comments", admin.GetComments)
		adminAPI.DELETE("/comments/:id", admin.DeleteComment)

		adminAPI.GET("/features", admin.GetFeatures)
		adminAPI.POST("/features", admin.CreateFeature)
		adminAPI.PATCH("/features/:id", admin.UpdateFeature)
		adminAPI.DELETE("/features/:id", admin.DeleteFeature)

		adminAPI.GET("/plan-feature-limits", admin.GetPlanFeatureLimits)
		adminAPI.POST("/plan-feature-limits", admin.CreatePlanFeatureLimit)
		adminAPI.PATCH("/plan-feature-limits/:id", admin.UpdatePlanFeatureLimit)
		adminAPI.DELETE("/plan-feature-limits/:id", admin.DeletePlanFeatureLimit)

		adminAPI.GET("/subscription-plans", admin.GetSubscriptionPlans)
		adminAPI.POST("/subscription-plans", admin.CreateSubscriptionPlan)
		adminAPI.PATCH("/subscription-plans/:id", admin.UpdateSubscriptionPlan)
		adminAPI.DELETE("/subscription-plans/:id", admin.DeleteSubscriptionPlan)

		adminAPI.GET("/payment-history", admin.GetPaymentHistory)
		adminAPI.POST("/notify", admin.SendNotification)
	}

	r.Run(":" + cfg.Port)
}
