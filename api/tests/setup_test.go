package tests

import (
	"api/libs"
	"api/middleware"
	"api/routes"
	"api/routes/admin"
	"api/testutil"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func setupFullAppRouter(db *gorm.DB) *gin.Engine {
	testutil.InitTestEnv()
	sched := libs.NewEmbedScheduler(db)

	r := gin.New()
	r.Use(func(ctx *gin.Context) {
		ctx.Set("db", db)
		ctx.Next()
	})

	auth := r.Group("/auth")
	{
		auth.POST("/login", routes.Login)
		auth.POST("/register", routes.Register)
		auth.POST("/refresh", routes.Refresh)
		auth.POST("/logout", routes.Logout)
		auth.POST("/forgot-password", routes.ForgotPassword)
		auth.POST("/reset-password", routes.ResetPassword)
		auth.POST("/verify-email", middleware.AuthMiddleware, routes.SendVerificationEmail)
		auth.POST("/verify-email/confirm", routes.ConfirmEmail)
	}

	authed := r.Group("/auth")
	authed.Use(middleware.AuthMiddleware)
	{
		authed.GET("/me", routes.Me)
		authed.PUT("/me", routes.UpdateMe)
		authed.DELETE("/me", routes.DeleteMe)
	}

	r.GET("/regions", routes.GetRegions)

	protected := r.Group("/")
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

	adminAPI := r.Group("/admin")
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
	}

	return r
}
