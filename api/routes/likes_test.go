package routes

import (
	"api/testutil"
	"api/models"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestGetLikes(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:  "Likes User",
		Email: "likes@example.com",
	}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	st := models.Store{Domain: "like-store.com", Name: "Like Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("failed to create store: %v", err)
	}

	p1 := models.Product{
		ID:           "like-p1",
		Title:        "Liked Product 1",
		Price:        10.0,
		Currency:     "USD",
		URL:          "http://example.com/l1",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	p2 := models.Product{
		ID:           "like-p2",
		Title:        "Liked Product 2",
		Price:        20.0,
		Currency:     "USD",
		URL:          "http://example.com/l2",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	if err := db.Create(&p1).Error; err != nil {
		t.Fatalf("failed to create p1: %v", err)
	}
	if err := db.Create(&p2).Error; err != nil {
		t.Fatalf("failed to create p2: %v", err)
	}

	e1 := models.Event{UserID: u.ID, ProductID: p1.ID, Action: "like"}
	e2 := models.Event{UserID: u.ID, ProductID: p2.ID, Action: "like"}
	if err := db.Create(&e1).Error; err != nil {
		t.Fatalf("failed to create e1: %v", err)
	}
	if err := db.Create(&e2).Error; err != nil {
		t.Fatalf("failed to create e2: %v", err)
	}

	r := gin.New()
	r.GET("/likes", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		GetLikes(ctx)
	})

	t.Run("missing user id", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/likes", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("invalid page", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/likes?page=0", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("success empty likes", func(t *testing.T) {
		uEmpty := models.User{Name: "No Likes", Email: "nolikes@example.com"}
		db.Create(&uEmpty)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/likes?page=1", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", uEmpty.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]any
		json.Unmarshal(w.Body.Bytes(), &res)
		prods := res["products"].([]any)
		if len(prods) != 0 {
			t.Errorf("expected 0 products, got %d", len(prods))
		}
	})

	t.Run("success with liked products", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/likes?page=1", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}

		prods := res["products"].([]any)
		if len(prods) != 2 {
			t.Errorf("expected 2 products, got %d", len(prods))
		}
	})
}
