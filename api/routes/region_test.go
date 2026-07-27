package routes

import (
	"api/models"
	"api/testutil"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestGetRegions(t *testing.T) {
	db := testutil.SetupTestDB(t)

	r1 := models.Region{Code: "USD", Name: "United States", CountryCode: "US"}
	r2 := models.Region{Code: "EUR", Name: "Europe", CountryCode: "EU"}
	if err := db.Create(&r1).Error; err != nil {
		t.Fatalf("failed to create region 1: %v", err)
	}
	if err := db.Create(&r2).Error; err != nil {
		t.Fatalf("failed to create region 2: %v", err)
	}

	r := gin.New()
	r.GET("/regions", func(ctx *gin.Context) {
		ctx.Set("db", db)
		GetRegions(ctx)
	})

	t.Run("get_regions_success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/regions", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res []models.Region
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if len(res) != 2 {
			t.Errorf("expected 2 regions, got %d", len(res))
		}
	})
}
