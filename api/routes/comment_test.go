package routes

import (
	"api/testutil"
	"api/models"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestAddComment(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:  "Commenter User",
		Email: "commenter@example.com",
	}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	st := models.Store{Domain: "comment-store.com", Name: "Comment Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("failed to create store: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "comm-prod-1",
		Title:        "Comment Product",
		Price:        15.0,
		Currency:     "USD",
		URL:          "http://example.com/c1",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	if err := db.Create(&p).Error; err != nil {
		t.Fatalf("failed to create product: %v", err)
	}

	r := gin.New()
	r.POST("/comment", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		AddComment(nil)(ctx)
	})

	t.Run("invalid request body", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/comment", bytes.NewBufferString(`{}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("unauthenticated user", func(t *testing.T) {
		body := map[string]string{"product_id": p.ID, "text": "Nice product!"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/comment", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("add comment success", func(t *testing.T) {
		body := map[string]string{"product_id": p.ID, "text": "Great product!"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/comment", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if res["message"] != "comment added" {
			t.Errorf("expected message 'comment added', got %v", res["message"])
		}
	})
}

func TestGetComments(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:  "Reader User",
		Email: "reader_comment@example.com",
	}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	st := models.Store{Domain: "reader-store.com", Name: "Reader Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("failed to create store: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "comm-prod-2",
		Title:        "Comment Product 2",
		Price:        20.0,
		Currency:     "USD",
		URL:          "http://example.com/c2",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	if err := db.Create(&p).Error; err != nil {
		t.Fatalf("failed to create product: %v", err)
	}

	c := models.Comment{
		UserID:    u.ID,
		ProductID: p.ID,
		Text:      "Insightful comment",
	}
	if err := db.Create(&c).Error; err != nil {
		t.Fatalf("failed to create comment: %v", err)
	}

	r := gin.New()
	r.GET("/product/:id/comments", func(ctx *gin.Context) {
		ctx.Set("db", db)
		GetComments(ctx)
	})

	t.Run("invalid page", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/product/comm-prod-2/comments?page=0", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("get comments success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/product/comm-prod-2/comments?page=1", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if res["total"].(float64) != 1 {
			t.Errorf("expected total 1, got %v", res["total"])
		}
	})
}

func TestReportComment(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:  "Reporter User",
		Email: "reporter_comment@example.com",
	}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	st := models.Store{Domain: "reporter-store.com", Name: "Reporter Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("failed to create store: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "comm-prod-4",
		Title:        "Comment Product 4",
		Price:        40.0,
		Currency:     "USD",
		URL:          "http://example.com/c4",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	if err := db.Create(&p).Error; err != nil {
		t.Fatalf("failed to create product: %v", err)
	}

	c := models.Comment{
		UserID:    u.ID,
		ProductID: p.ID,
		Text:      "Reportable comment",
	}
	if err := db.Create(&c).Error; err != nil {
		t.Fatalf("failed to create comment: %v", err)
	}

	r := gin.New()
	r.POST("/comment/:id/report", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		ReportComment(ctx)
	})

	t.Run("unauthenticated", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", fmt.Sprintf("/comment/%d/report", c.ID), nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("comment not found", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/comment/999999/report", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected status 404, got %d", w.Code)
		}
	})

	t.Run("report comment success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", fmt.Sprintf("/comment/%d/report", c.ID), nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var updated models.Comment
		if err := db.First(&updated, c.ID).Error; err != nil {
			t.Fatalf("failed to reload comment: %v", err)
		}
		if !updated.IsReported {
			t.Error("expected comment to be reported")
		}
		if updated.ReportedAt == nil {
			t.Error("expected ReportedAt to be set")
		}
		var reporters []uint
		if err := json.Unmarshal(updated.ReportedBy, &reporters); err != nil {
			t.Fatalf("failed to parse ReportedBy: %v", err)
		}
		if len(reporters) != 1 || reporters[0] != u.ID {
			t.Errorf("expected reporters to contain %d, got %v", u.ID, reporters)
		}
	})

	t.Run("duplicate report not double-counted", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", fmt.Sprintf("/comment/%d/report", c.ID), nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var updated models.Comment
		if err := db.First(&updated, c.ID).Error; err != nil {
			t.Fatalf("failed to reload comment: %v", err)
		}
		var reporters []uint
		if err := json.Unmarshal(updated.ReportedBy, &reporters); err != nil {
			t.Fatalf("failed to parse ReportedBy: %v", err)
		}
		if len(reporters) != 1 {
			t.Errorf("expected 1 reporter after duplicate, got %v", reporters)
		}
	})
}

func TestDeleteComment(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:  "Owner User",
		Email: "owner_comment@example.com",
	}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	st := models.Store{Domain: "owner-store.com", Name: "Owner Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("failed to create store: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "comm-prod-3",
		Title:        "Comment Product 3",
		Price:        30.0,
		Currency:     "USD",
		URL:          "http://example.com/c3",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	if err := db.Create(&p).Error; err != nil {
		t.Fatalf("failed to create product: %v", err)
	}

	c := models.Comment{
		UserID:    u.ID,
		ProductID: p.ID,
		Text:      "Comment to delete",
	}
	if err := db.Create(&c).Error; err != nil {
		t.Fatalf("failed to create comment: %v", err)
	}

	r := gin.New()
	r.DELETE("/comment/:id", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		DeleteComment(ctx)
	})

	t.Run("unauthenticated", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", fmt.Sprintf("/comment/%d", c.ID), nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("comment not found", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/comment/999999", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected status 404, got %d", w.Code)
		}
	})

	t.Run("delete comment success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", fmt.Sprintf("/comment/%d", c.ID), nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var count int64
		db.Model(&models.Comment{}).Where("id = ?", c.ID).Count(&count)
		if count != 0 {
			t.Errorf("expected comment to be deleted, found %d", count)
		}
	})

	t.Run("invalid non-numeric comment ID", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/comment/abc", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected status 404, got %d", w.Code)
		}
	})
}
