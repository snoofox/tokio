package admin

import (
	"api/models"
	"api/utils"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type productIn struct {
	ID             string   `json:"id" binding:"required"`
	URL            string   `json:"url" binding:"required"`
	Title          string   `json:"title" binding:"required"`
	Brand          string   `json:"brand"`
	Price          float64  `json:"price" binding:"required"`
	CompareAtPrice *float64 `json:"compare_at_price"`
	Currency       string   `json:"currency" binding:"required"`
	Color          string   `json:"color"`
	Fabric         string   `json:"fabric"`
	Fit            string   `json:"fit"`
	Gender         string   `json:"gender"`
	Category       string   `json:"category"`
	Desc           string   `json:"desc"`
	Caption        string   `json:"caption"`
	Tags           []string `json:"tags"`
	Images         []string `json:"images"`
	Available      bool     `json:"available"`
}

type productUpd struct {
	URL       string   `json:"url"`
	Title     string   `json:"title"`
	Brand     string   `json:"brand"`
	Price     *float64 `json:"price"`
	Currency  string   `json:"currency"`
	Color     string   `json:"color"`
	Fabric    string   `json:"fabric"`
	Fit       string   `json:"fit"`
	Gender    string   `json:"gender"`
	Category  string   `json:"category"`
	Desc      string   `json:"desc"`
	Caption   string   `json:"caption"`
	Tags      []string `json:"tags"`
	Images    []string `json:"images"`
	Available *bool    `json:"available"`
}

func toJSONB(items []string) datatypes.JSON {
	if len(items) == 0 {
		return nil
	}
	data, _ := json.Marshal(items)
	return data
}

func GetProducts(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.Product{}).Preload("Store")

	if s := ctx.Query("search"); s != "" {
		q = q.Where("title ILIKE ? OR brand ILIKE ? OR category ILIKE ?", "%"+s+"%", "%"+s+"%", "%"+s+"%")
	}
	if g := ctx.Query("gender"); g != "" {
		q = q.Where("gender = ?", g)
	}
	if cat := ctx.Query("category"); cat != "" {
		q = q.Where("category = ?", cat)
	}
	if a := ctx.Query("available"); a != "" {
		q = q.Where("available = ?", a == "true")
	}
	if hc := ctx.Query("has_caption"); hc == "true" {
		q = q.Where("caption IS NOT NULL AND caption != ''")
	} else if hc == "false" {
		q = q.Where("caption IS NULL OR caption = ''")
	}

	var ps []models.Product
	res, err := paginate(ctx, q, &ps)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	for i := range ps {
		ps[i].Images = utils.ProxyImagesJSON(ps[i].Images)
	}

	ctx.JSON(http.StatusOK, gin.H{"products": ps, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func CreateProduct(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in productIn
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var domain string
	if u, err := url.Parse(in.URL); err == nil {
		domain = strings.ToLower(u.Hostname())
	}

	if domain == "" {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid product url"})
		return
	}

	var store models.Store
	if err := db.Where(models.Store{Domain: domain}).FirstOrCreate(&store).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to find/create store"})
		return
	}

	p := models.Product{
		ID:             in.ID,
		URL:            in.URL,
		Title:          in.Title,
		Brand:          in.Brand,
		Price:          in.Price,
		CompareAtPrice: in.CompareAtPrice,
		Currency:       in.Currency,
		Color:          in.Color,
		Fabric:         in.Fabric,
		Fit:            in.Fit,
		Gender:         in.Gender,
		Category:       in.Category,
		Desc:           in.Desc,
		Caption:        in.Caption,
		Available:      in.Available,
		FetchAt:        time.Now(),
		StoreID:        store.ID,
		Store:          &store,
	}

	if in.Tags != nil {
		p.Tags = toJSONB(in.Tags)
	}
	if in.Images != nil {
		p.Images = toJSONB(in.Images)
	}

	if err := db.Create(&p).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create product"})
		return
	}

	p.Images = utils.ProxyImagesJSON(p.Images)

	ctx.JSON(http.StatusCreated, gin.H{"product": p})
}

func UpdateProduct(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	id := ctx.Param("id")

	var p models.Product
	if err := db.First(&p, "id = ?", id).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}

	var in productUpd
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// map[string]any is used here because values are mixed types as required by GORM's Updates method.
	upd := map[string]any{}
	if in.URL != "" {
		upd["url"] = in.URL
		if u, err := url.Parse(in.URL); err == nil {
			domain := strings.ToLower(u.Hostname())
			if domain != "" {
				var store models.Store
				if err := db.Where(models.Store{Domain: domain}).FirstOrCreate(&store).Error; err == nil {
					upd["store_id"] = store.ID
				}
			}
		}
	}
	if in.Title != "" {
		upd["title"] = in.Title
	}
	if in.Brand != "" {
		upd["brand"] = in.Brand
	}
	if in.Price != nil {
		upd["price"] = *in.Price
	}
	if in.Currency != "" {
		upd["currency"] = in.Currency
	}
	if in.Color != "" {
		upd["color"] = in.Color
	}
	if in.Fabric != "" {
		upd["fabric"] = in.Fabric
	}
	if in.Fit != "" {
		upd["fit"] = in.Fit
	}
	if in.Gender != "" {
		upd["gender"] = in.Gender
	}
	if in.Category != "" {
		upd["category"] = in.Category
	}
	if in.Desc != "" {
		upd["desc"] = in.Desc
	}
	if in.Caption != "" {
		upd["caption"] = in.Caption
	}
	if in.Tags != nil {
		upd["tags"] = toJSONB(in.Tags)
	}
	if in.Images != nil {
		upd["images"] = toJSONB(in.Images)
	}
	if in.Available != nil {
		upd["available"] = *in.Available
	}

	if len(upd) > 0 {
		if err := db.Model(&p).Updates(upd).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update product"})
			return
		}
	}

	db.Preload("Store").First(&p, "id = ?", id)
	p.Images = utils.ProxyImagesJSON(p.Images)
	ctx.JSON(http.StatusOK, gin.H{"product": p})
}

func DeleteProduct(qd *qdrant.Client) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		db := ctx.MustGet("db").(*gorm.DB)
		id := ctx.Param("id")

	if qd != nil {
		qid := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(id)).String()
		_, err := qd.Delete(ctx.Request.Context(), &qdrant.DeletePoints{
			CollectionName: "products",
			Points:         qdrant.NewPointsSelector(qdrant.NewIDUUID(qid)),
			Wait:           qdrant.PtrOf(true),
		})
		if err != nil {
			slog.Error("failed to delete product embedding from qdrant", "err", err, "id", id, "qid", qid)
		}
	}

	if err := db.Delete(&models.Product{}, "id = ?", id).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete product"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "product deleted"})
	}
}
