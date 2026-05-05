package main

import (
	"api/config"
	"api/db"
	"api/middleware"
	"api/routes"
	"api/routes/admin"
	"api/util"
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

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

	app, err := firebase.NewApp(context.Background(), nil, option.WithCredentialsJSON([]byte(cfg.FirebaseServiceAccount)))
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
		AllowOriginFunc: func(origin string) bool {
			return true
		},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"},
		AllowHeaders:     []string{"*"},
		ExposeHeaders:    []string{"*"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))

	r.Use(middleware.RateLimitMiddleware())
	r.Use(func(c *gin.Context) {
		c.Set("db", database)
		c.Set("fcm", fcmClient)
		c.Next()
	})

	ctx, stop := context.WithCancel(context.Background())
	defer stop()

	util.AlertWorker(ctx, database, fcmClient)
	go util.PullScraper(ctx, database)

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
		auth.POST("/verify-email", middleware.AuthMiddleware, routes.SendVerificationEmail)
		auth.DELETE("/me", middleware.AuthMiddleware, func(c *gin.Context) {
			c.Set("vector", client)
			routes.DeleteMe(c)
		})
	}

	r.GET("/regions", routes.GetRegions)
	r.GET("/auth/verify-email/confirm", routes.VerifyEmail)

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
		protected.Match([]string{"GET", "POST"}, "/search", func(c *gin.Context) {
			c.Set("vector", client)
			routes.Search(c)
		})
		protected.POST("/bookmark", routes.ToggleBookmark)
		protected.GET("/bookmarks", routes.GetBookmarks)
		protected.POST("/review", func(c *gin.Context) {
			c.Set("vector", client)
			routes.AddReview(c)
		})
		protected.GET("/product/:id/reviews", routes.GetReviews)
		protected.GET("/product/:id/my-review", routes.GetMyReview)
		protected.DELETE("/review/:id", routes.DeleteReview)
		protected.POST("/review/reply", routes.AddReply)
		protected.GET("/review/:id/replies", routes.GetReplies)
		protected.DELETE("/review/reply/:id", routes.DeleteReply)
		protected.GET("/product/:id/price-history", routes.ProductPriceHistory)
		protected.POST("/product/:id/alert", routes.CreatePriceAlert)
		protected.GET("/product/:id/alert", routes.GetProductAlert)
		protected.GET("/alerts", routes.GetPriceAlerts)
		protected.DELETE("/alerts/:id", routes.DeletePriceAlert)
		protected.GET("/api/conversations", routes.GetConversations)
		protected.DELETE("/api/conversations/:id", routes.DeleteConversation)
		protected.GET("/api/chat/history", routes.GetChatHistory)
		protected.DELETE("/api/chat/history", routes.ClearChatHistory)
		protected.POST("/api/chat", routes.Chat)
		protected.POST("/api/workflow/start", routes.StartShoppingWorkflow)
		protected.POST("/api/workflow/resume", routes.ResumeShoppingWorkflow)
		protected.GET("/wardrobe", routes.GetWardrobeItems)
		protected.POST("/wardrobe", routes.AddWardrobeItem)
		protected.DELETE("/wardrobe/:id", routes.DeleteWardrobeItem)
		protected.POST("/api/tryon", routes.TryOn)
		protected.GET("/plans", routes.GetSubscriptionPlans)
		protected.GET("/subscription", routes.GetUserSubscription)
		protected.POST("/subscription/verify", routes.VerifyAndRecordSubscription)
	}

	adminAPI := r.Group("/admin")
	adminAPI.Use(middleware.AuthMiddleware)
	adminAPI.Use(middleware.AdminMiddleware)
	adminAPI.Use(func(c *gin.Context) {
		c.Set("vector", client)
		c.Next()
	})
	{
		adminAPI.GET("/products", admin.GetProducts)
		adminAPI.POST("/products", admin.CreateProduct)
		adminAPI.PATCH("/products/:id", admin.UpdateProduct)
		adminAPI.DELETE("/products/:id", admin.DeleteProduct)

		adminAPI.GET("/users", admin.GetUsers)
		adminAPI.GET("/users/:id", admin.GetUser)
		adminAPI.PATCH("/users/:id", admin.UpdateUser)
		adminAPI.DELETE("/users/:id", admin.DeleteUser)

		adminAPI.GET("/regions", admin.GetRegions)
		adminAPI.POST("/regions", admin.CreateRegion)
		adminAPI.PATCH("/regions/:id", admin.UpdateRegion)
		adminAPI.DELETE("/regions/:id", admin.DeleteRegion)

		adminAPI.GET("/reviews", admin.GetReviews)
		adminAPI.PATCH("/reviews/:id", admin.UpdateReviewStatus)
		adminAPI.DELETE("/reviews/:id", admin.DeleteReview)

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

	srv := &http.Server{
		Addr:    ":" + cfg.Port,
		Handler: r,
	}

	go func() {
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			fmt.Fprintf(os.Stderr, "ERROR: %v\n", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	fmt.Fprintln(os.Stderr, "Shutting down server...")

	stop()

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		fmt.Fprintf(os.Stderr, "Server forced to shutdown: %v\n", err)
	}

	fmt.Fprintln(os.Stderr, "Server exiting")
}
