package main

import (
	"api/config"
	"api/db"
	"api/middleware"
	"api/routes"
	"api/tables"
	"fmt"
	"net/url"
	"os"
	"time"

	_ "github.com/GoAdminGroup/go-admin/adapter/gin"
	"github.com/GoAdminGroup/go-admin/engine"
	goadminconfig "github.com/GoAdminGroup/go-admin/modules/config"
	_ "github.com/GoAdminGroup/go-admin/modules/db/drivers/postgres"
	"github.com/GoAdminGroup/go-admin/modules/language"
	"github.com/GoAdminGroup/themes/adminlte"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"github.com/qdrant/go-client/qdrant"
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

	fmt.Fprintf(os.Stderr, "Environment variables loaded:\n")
	fmt.Fprintf(os.Stderr, "  QDRANT_URL: %s\n", cfg.QdrantURL)
	fmt.Fprintf(os.Stderr, "  QDRANT_PORT: %d\n", cfg.QdrantPort)
	fmt.Fprintf(os.Stderr, "  QDRANT_HTTPS: %v\n", cfg.QdrantHTTPS)
	fmt.Fprintf(os.Stderr, "  PORT: %s\n", cfg.Port)

	fmt.Fprintln(os.Stderr, "Connecting to database...")
	database := db.GetDB()
	fmt.Fprintln(os.Stderr, "Database connected")

	fmt.Fprintln(os.Stderr, "Initializing Qdrant client...")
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

	adminAPI := r.Group("/admin")
	adminAPI.Use(middleware.AuthMiddleware)
	adminAPI.Use(middleware.AdminMiddleware)
	{
		adminAPI.GET("/products", routes.GetProducts)
		adminAPI.POST("/products", routes.CreateProduct)
		adminAPI.PATCH("/products/:id", routes.UpdateProduct)
		adminAPI.DELETE("/products/:id", routes.DeleteProduct)
	}

	eng := engine.Default()

	parsedURL, err := url.Parse(cfg.DatabaseURL)
	if err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to parse DATABASE_URL: %v\n", err)
	}

	dbHost := parsedURL.Hostname()
	dbPort := parsedURL.Port()
	if dbPort == "" {
		dbPort = "5432"
	}
	dbUser := parsedURL.User.Username()
	dbPass, _ := parsedURL.User.Password()
	dbName := parsedURL.Path[1:]

	goadminCfg := goadminconfig.Config{
		Env: "prod",
		Databases: goadminconfig.DatabaseList{
			"default": {
				Host:            dbHost,
				Port:            dbPort,
				User:            dbUser,
				Pwd:             dbPass,
				Name:            dbName,
				MaxIdleConns:    10,
				MaxOpenConns:    50,
				ConnMaxLifetime: time.Hour,
				Driver:          goadminconfig.DriverPostgresql,
			},
		},
		UrlPrefix: "goadmin",
		Store: goadminconfig.Store{
			Path:   "./uploads",
			Prefix: "uploads",
		},
		Language:           language.EN,
		IndexUrl:           "/",
		Debug:              cfg.IsDev(),
		AccessAssetsLogOff: true,
		ColorScheme:        adminlte.ColorschemeSkinBlack,
	}

	if err := eng.AddConfig(&goadminCfg).
		AddGenerator("products", tables.GetProductTable).
		AddGenerator("users", tables.GetUserTable).
		AddGenerator("comments", tables.GetCommentTable).
		AddGenerator("features", tables.GetFeatureTable).
		AddGenerator("plans", tables.GetSubscriptionPlanTable).
		AddGenerator("plan_limits", tables.GetPlanFeatureLimitTable).
		Use(r); err != nil {
		fmt.Fprintf(os.Stderr, "ERROR: Failed to initialize goAdmin: %v\n", err)
	}

	fmt.Fprintln(os.Stderr, "goAdmin initialized at /goadmin")

	fmt.Fprintf(os.Stderr, "Starting server on port %s...\n", cfg.Port)
	r.Run(":" + cfg.Port)
}
