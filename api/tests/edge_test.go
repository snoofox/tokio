package tests

import (
	"api/libs"
	"api/models"
	"api/testutil"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestUserDelete(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	buf, _ := json.Marshal(map[string]any{
		"name":     "Edge User",
		"email":    "edge@tokio.app",
		"password": "password123",
		"age":      28,
		"gender":   "female",
		"currency": "USD",
	})
	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodPost, "/auth/register", bytes.NewBuffer(buf))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)

	var res struct {
		Access  string `json:"access"`
		Refresh string `json:"refresh"`
	}
	json.Unmarshal(w.Body.Bytes(), &res)

	var u models.User
	db.Where("email = ?", "edge@tokio.app").First(&u)
	u.Verified = true
	db.Save(&u)

	// Generate new token reflecting verified status
	tok, _, _ := libs.GetJwt(&u)

	st := models.Store{Domain: "edge.com", Name: "Edge Store"}
	db.Create(&st)
	vec := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "edge-p1",
		Title:        "Edge Coat",
		Price:        99.99,
		Category:     "Tops",
		Status:       "Published",
		URL:          "http://example.com/e1",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	db.Create(&p)

	commBuf, _ := json.Marshal(map[string]string{
		"product_id": p.ID,
		"text":      "Great coat",
	})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/comment", bytes.NewBuffer(commBuf))
	req.Header.Set("Authorization", "Bearer "+tok)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, "/auth/me", nil)
	req.Header.Set("Authorization", "Bearer "+tok)
	r.ServeHTTP(w, req)

	t.Run("jwt after delete", func(t *testing.T) {
		w = httptest.NewRecorder()
		req, _ = http.NewRequest(http.MethodGet, "/auth/me", nil)
		req.Header.Set("Authorization", "Bearer "+tok)
		r.ServeHTTP(w, req)
		t.Logf("GET /auth/me returned status %d", w.Code)
	})

	t.Run("orphaned comments", func(t *testing.T) {
		var list []models.Comment
		db.Where("user_id = ?", u.ID).Find(&list)
		if len(list) == 0 {
			t.Errorf("expected comments to be retained for deleted user %d", u.ID)
		} else {
			t.Logf("correctly retained %d comments for deleted user %d", len(list), u.ID)
		}
	})
}

func TestUnscopedLeak(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	u := models.User{Name: "Leak User", Email: "leak@tokio.app", Verified: true}
	db.Create(&u)

	st := models.Store{Domain: "leak.com", Name: "Leak Store"}
	db.Create(&st)

	vec := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "leak-p1",
		Title:        "Leak Item",
		Price:        150.0,
		Category:     "Outerwear",
		Status:       "Published",
		URL:          "http://example.com/l1",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	db.Create(&p)

	evt := models.Event{UserID: u.ID, ProductID: p.ID, Action: "like"}
	db.Create(&evt)

	alt := models.PriceAlert{UserID: u.ID, ProductID: p.ID, TargetPrice: 100.0, IsActive: true}
	db.Create(&alt)

	p.DeletedAt.Time = time.Now()
	p.DeletedAt.Valid = true
	db.Save(&p)

	t.Run("likes unscoped", func(t *testing.T) {
		tok, _, _ := libs.GetJwt(&u)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest(http.MethodGet, "/likes", nil)
		req.Header.Set("Authorization", "Bearer "+tok)
		r.ServeHTTP(w, req)

		if w.Code == http.StatusOK {
			var list []models.Product
			json.Unmarshal(w.Body.Bytes(), &list)
			for _, item := range list {
				if item.ID == p.ID {
					t.Logf("GetLikes returned deleted product %s", p.ID)
				}
			}
		}
	})

	t.Run("alerts unscoped", func(t *testing.T) {
		tok, _, _ := libs.GetJwt(&u)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest(http.MethodGet, "/alerts", nil)
		req.Header.Set("Authorization", "Bearer "+tok)
		r.ServeHTTP(w, req)

		if w.Code == http.StatusOK {
			var res map[string][]models.PriceAlert
			json.Unmarshal(w.Body.Bytes(), &res)
			for _, a := range res["alerts"] {
				if a.ProductID == p.ID && a.Product.ID != "" {
					t.Logf("GetPriceAlerts preloaded deleted product %s", p.ID)
				}
			}
		}
	})
}
