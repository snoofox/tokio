package routes

import (
	"api/models"
	"api/testutil"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestEvent(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:  "Event User",
		Email: "eventuser@example.com",
	}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	st := models.Store{Domain: "event-store.com", Name: "Event Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("failed to create store: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "event-prod-1",
		Title:        "Event Product",
		Price:        49.99,
		Currency:     "USD",
		URL:          "http://example.com/evt1",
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
	r.POST("/event", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		Event(nil)(ctx)
	})

	t.Run("invalid request body", func(t *testing.T) {
		b, _ := json.Marshal(map[string]any{"action": "like"})
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/event", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected 400, got %d", w.Code)
		}
	})

	t.Run("missing user id", func(t *testing.T) {
		b, _ := json.Marshal(map[string]any{"product_id": p.ID, "action": "like"})
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/event", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected 400, got %d", w.Code)
		}
	})

	t.Run("product not found", func(t *testing.T) {
		b, _ := json.Marshal(map[string]any{"product_id": "non-existent", "action": "like"})
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/event", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected 404, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("like and duplicate like", func(t *testing.T) {
		b, _ := json.Marshal(map[string]any{"product_id": p.ID, "action": "like"})
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/event", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
		}

		// Repeat like
		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", "/event", bytes.NewBuffer(b))
		req2.Header.Set("Content-Type", "application/json")
		req2.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusOK {
			t.Errorf("expected 200 on duplicate like, got %d", w2.Code)
		}
	})

	t.Run("unlike action", func(t *testing.T) {
		b, _ := json.Marshal(map[string]any{"product_id": p.ID, "action": "unlike"})
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/event", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Errorf("expected 200, got %d: %s", w.Code, w.Body.String())
		}
	})

	t.Run("dislike and undislike action", func(t *testing.T) {
		bDislike, _ := json.Marshal(map[string]any{"product_id": p.ID, "action": "dislike"})
		w1 := httptest.NewRecorder()
		req1, _ := http.NewRequest("POST", "/event", bytes.NewBuffer(bDislike))
		req1.Header.Set("Content-Type", "application/json")
		req1.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w1, req1)

		if w1.Code != http.StatusOK {
			t.Fatalf("expected 200 on dislike, got %d: %s", w1.Code, w1.Body.String())
		}

		bUndislike, _ := json.Marshal(map[string]any{"product_id": p.ID, "action": "undislike"})
		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("POST", "/event", bytes.NewBuffer(bUndislike))
		req2.Header.Set("Content-Type", "application/json")
		req2.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusOK {
			t.Errorf("expected 200 on undislike, got %d: %s", w2.Code, w2.Body.String())
		}
	})
}
