package main

import (
	"api/config"
	"api/db"
	"api/libs"
	"api/middleware"
	"api/routes"
	"api/routes/admin"
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	firebase "firebase.google.com/go/v4"
	"github.com/gin-contrib/cors"
	"github.com/gin-contrib/timeout"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"google.golang.org/api/androidpublisher/v3"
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
	fmt.Fprintln(os.Stderr, "loaded config")

	db, err := db.InitDB()
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: %v\n", err)
		return
	}
	fmt.Fprintln(os.Stderr, "db initialized")

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	fb, err := firebase.NewApp(ctx, nil, option.WithAuthCredentialsJSON(option.ServiceAccount, []byte(cfg.FirebaseServiceAccount)))
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to initialize Firebase app: %v\n", err)
		return
	}
	fmt.Fprintln(os.Stderr, "firebase initialized")

	fcm, err := fb.Messaging(context.Background())
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to initialize FCM client: %v\n", err)
		return
	}

	ctx2, cancel2 := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel2()

	androidPub, err := androidpublisher.NewService(ctx2, option.WithAuthCredentialsJSON(option.ServiceAccount, []byte(cfg.FirebaseServiceAccount)))
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to initialize Android Publisher client: %v\n", err)
		return
	}
	fmt.Fprintln(os.Stderr, "androidpub initialized")

	sched := libs.NewEmbedScheduler(db)

	r := gin.Default()
	r.UseRawPath = true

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

	rateLimiter := middleware.RateLimitMiddleware()
	authRateLimiter := middleware.AuthRateLimitMiddleware()
	r.TrustedPlatform = gin.PlatformCloudflare

	timeoutMw := timeout.New(
		timeout.WithTimeout(30*time.Second),
		timeout.WithResponse(func(ctx *gin.Context) {
			ctx.JSON(http.StatusGatewayTimeout, gin.H{"error": "Request timeout"})
		}),
	)
	r.Use(func(ctx *gin.Context) {
		ctx.Set("db", db.WithContext(ctx.Request.Context()))
		ctx.Set("androidpub", androidPub)
		ctx.Next()
	})

	rootCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		libs.AlertWorker(rootCtx, db, fcm)
	}()
	go func() {
		defer wg.Done()
		libs.ScraperConsumer(rootCtx, db)
	}()

	r.Static("/uploads", "./uploads")

	auth := r.Group("/auth", timeoutMw, authRateLimiter)
	{
		auth.POST("/login", routes.Login)
		auth.POST("/register", routes.Register)
		auth.POST("/refresh", routes.Refresh)
		auth.POST("/logout", routes.Logout)
		auth.POST("/forgot-password", routes.ForgotPassword)
		auth.POST("/reset-password", routes.ResetPassword)
		auth.POST("/oauth/:provider/callback", routes.OAuthCallback)
		auth.POST("/upload", middleware.AuthMiddleware, routes.Upload)
		auth.PUT("/push-token", middleware.AuthMiddleware, routes.UpdatePushToken)
		auth.POST("/verify-email", middleware.AuthMiddleware, routes.SendVerificationEmail)
		auth.POST("/verify-email/confirm", routes.ConfirmEmail)
	}

	authed := r.Group("/auth", timeoutMw, rateLimiter)
	authed.Use(middleware.AuthMiddleware)
	{
		authed.GET("/me", routes.Me)
		authed.PUT("/me", routes.UpdateMe)
		authed.DELETE("/me", routes.DeleteMe)
	}

	r.GET("/regions", timeoutMw, rateLimiter, routes.GetRegions)

	protected := r.Group("/", timeoutMw, rateLimiter)
	protected.Use(middleware.AuthMiddleware)
	protected.Use(middleware.RequireVerify)
	{
		protected.GET("/", routes.Ping)
		protected.GET("/feed", routes.Feed)
		protected.POST("/event", routes.Event(sched))
		protected.GET("/product/:id", routes.ProductDetails)
		protected.Match([]string{"GET", "POST"}, "/search", routes.Search)
		protected.GET("/likes", routes.GetLikes)
		protected.POST("/comment", routes.AddComment(sched))
		protected.GET("/product/:id/comments", routes.GetComments)
		protected.GET("/product/:id/similar", routes.SimilarProducts)
		protected.DELETE("/comment/:id", routes.DeleteComment)
		protected.POST("/comment/:id/report", routes.ReportComment)
		protected.GET("/product/:id/price-history", routes.ProductPriceHistory)
		protected.POST("/product/:id/alert", routes.CreatePriceAlert)
		protected.GET("/product/:id/alert", routes.GetProductAlert)
		protected.GET("/alerts", routes.GetPriceAlerts)
		protected.DELETE("/alerts/:id", routes.DeletePriceAlert)
		protected.GET("/wardrobe", routes.GetWardrobeItems)
		protected.POST("/wardrobe", routes.AddWardrobeItem)
		protected.DELETE("/wardrobe/:id", routes.DeleteWardrobeItem)
		protected.GET("/credits", routes.GetCredits)
		protected.GET("/credits/packs", routes.GetPacks)
		protected.POST("/credits/purchase", routes.PurchasePack)
	}

	longProtected := r.Group("/", rateLimiter)
	longProtected.Use(middleware.AuthMiddleware)
	longProtected.Use(middleware.RequireVerify)
	{
		longProtected.POST("/api/tryon", routes.TryOn)
	}

	adminAPI := r.Group("/admin", timeoutMw)
	adminAPI.Use(middleware.AuthMiddleware)
	adminAPI.Use(middleware.RequireVerify)
	adminAPI.Use(func(ctx *gin.Context) {
		if role, _ := ctx.Get("role"); role != "admin" {
			ctx.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "admin access required"})
			return
		}
		ctx.Next()
	})
	{
		adminAPI.GET("/products", admin.GetProducts)
		adminAPI.POST("/products", admin.CreateProduct)
		adminAPI.PATCH("/products/:id", admin.UpdateProduct)
		adminAPI.DELETE("/products/:id", admin.DeleteProduct)

		adminAPI.GET("/stores", admin.GetStores)
		adminAPI.POST("/stores", admin.CreateStore)
		adminAPI.GET("/stores/:id", admin.GetStore)
		adminAPI.PATCH("/stores/:id", admin.UpdateStore)
		adminAPI.DELETE("/stores/:id", admin.DeleteStore)

		adminAPI.GET("/scraper-stores", admin.GetScraperStores)
		adminAPI.POST("/scraper-stores", admin.CreateScraperStore)
		adminAPI.GET("/scraper-stores/:id", admin.GetScraperStore)
		adminAPI.PATCH("/scraper-stores/:id", admin.UpdateScraperStore)
		adminAPI.DELETE("/scraper-stores/:id", admin.DeleteScraperStore)
		adminAPI.POST("/scraper-stores/:id/crawl", admin.CrawlScraperStoreNow)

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

		adminAPI.GET("/packs", admin.GetPacks)
		adminAPI.POST("/packs", admin.CreatePack)
		adminAPI.PATCH("/packs/:id", admin.UpdatePack)
		adminAPI.DELETE("/packs/:id", admin.DeletePack)

		adminAPI.GET("/settings", admin.GetSettings)
		adminAPI.PUT("/settings", admin.UpsertSetting)
		adminAPI.DELETE("/settings/:key", admin.DeleteSetting)

		adminAPI.GET("/payment-history", admin.GetPaymentHistory)
		adminAPI.GET("/credits/analytics", admin.GetCreditAnalytics)
		adminAPI.GET("/credits/transactions", admin.GetCreditTransactions)
		adminAPI.POST("/credits/grant", admin.GrantCredits)
		adminAPI.POST("/notify", admin.SendNotification(fcm))
	}

	srv := &http.Server{
		Addr:         ":" + cfg.Port,
		Handler:      r,
		ReadTimeout:  300 * time.Second,
		WriteTimeout: 300 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() { errCh <- srv.ListenAndServe() }()

	select {
	case err := <-errCh:
		fmt.Fprintf(os.Stderr, "ERROR: %v\n", err)
	case <-rootCtx.Done():
		fmt.Fprintln(os.Stderr, "shutdown signal received")
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: server shutdown: %v\n", err)
	}

	stop()
	wg.Wait()

	if sqlDB, err := db.DB(); err == nil {
		sqlDB.Close()
	}
}
