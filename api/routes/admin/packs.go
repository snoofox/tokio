package admin

import (
	"api/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type packIn struct {
	Name     string  `json:"name" binding:"required"`
	Credits  float64 `json:"credits" binding:"required"`
	Tokens   int64   `json:"tokens"`
	Price    float64 `json:"price" binding:"required"`
	Currency string  `json:"currency"`
	AppleID  string  `json:"appleId"`
	GoogleID string  `json:"googleId"`
	Active   *bool   `json:"active"`
}

type packUpd struct {
	Name     string   `json:"name"`
	Credits  *float64 `json:"credits"`
	Tokens   *int64   `json:"tokens"`
	Price    *float64 `json:"price"`
	Currency string   `json:"currency"`
	AppleID  string   `json:"appleId"`
	GoogleID string   `json:"googleId"`
	Active   *bool    `json:"active"`
}

func GetPacks(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	q := db.Model(&models.Pack{})
	if s := ctx.Query("search"); s != "" {
		q = q.Where("name ILIKE ?", "%"+s+"%")
	}
	if a := ctx.Query("active"); a != "" {
		q = q.Where("active = ?", a == "true")
	}

	var packs []models.Pack
	res, err := paginate(ctx, q, &packs)
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "query failed"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"packs": packs, "page": res.Page, "total": res.Total, "pages": res.Pages})
}

func CreatePack(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	var in packIn
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	p := models.Pack{
		Name:     in.Name,
		Credits:  in.Credits,
		Tokens:   in.Tokens,
		Price:    in.Price,
		Currency: in.Currency,
	}
	if p.Currency == "" {
		p.Currency = "USD"
	}
	if in.AppleID != "" {
		p.AppleID = &in.AppleID
	}
	if in.GoogleID != "" {
		p.GoogleID = &in.GoogleID
	}
	if in.Active != nil {
		p.Active = *in.Active
	} else {
		p.Active = true
	}

	if err := db.Create(&p).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create pack: " + err.Error()})
		return
	}

	ctx.JSON(http.StatusCreated, gin.H{"pack": p})
}

func UpdatePack(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	pid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid pack id"})
		return
	}

	var p models.Pack
	if err := db.First(&p, pid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "pack not found"})
		return
	}

	var in packUpd
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// map[string]any required by GORM's Updates to handle zero-value fields correctly.
	upd := map[string]any{}
	if in.Name != "" {
		upd["name"] = in.Name
	}
	if in.Credits != nil {
		upd["credits"] = *in.Credits
	}
	if in.Tokens != nil {
		upd["tokens"] = *in.Tokens
	}
	if in.Price != nil {
		upd["price"] = *in.Price
	}
	if in.Currency != "" {
		upd["currency"] = in.Currency
	}
	if in.AppleID != "" {
		upd["apple_id"] = in.AppleID
	}
	if in.GoogleID != "" {
		upd["google_id"] = in.GoogleID
	}
	if in.Active != nil {
		upd["active"] = *in.Active
	}

	if len(upd) > 0 {
		if err := db.Model(&p).Updates(upd).Error; err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update pack: " + err.Error()})
			return
		}
	}

	db.First(&p, pid)
	ctx.JSON(http.StatusOK, gin.H{"pack": p})
}

func DeletePack(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)

	pid, err := strconv.ParseUint(ctx.Param("id"), 10, 32)
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid pack id"})
		return
	}

	var p models.Pack
	if err := db.First(&p, pid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "pack not found"})
		return
	}

	if err := db.Delete(&p).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete pack"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "pack deleted"})
}
