package tests

import (
	"api/libs"
	"api/models"
	"api/testutil"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestCommentAndFeedIntegration(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	u := models.User{Name: "Social User", Email: "social@tokio.app", Verified: true, Role: "user"}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("create user failed: %v", err)
	}
	acc, _, _ := libs.GetJwt(&u)

	st := models.Store{Domain: "social-store.com", Name: "Social Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("create store failed: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	p := models.Product{
		ID:           "prod_200",
		Title:        "Social Hoodie",
		Price:        80.00,
		Currency:     "USD",
		URL:          "https://example.com/prod_200",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	if err := db.Create(&p).Error; err != nil {
		t.Fatalf("create product failed: %v", err)
	}

	buf, _ := json.Marshal(map[string]string{"product_id": "prod_200", "action": "like"})
	w := httptest.NewRecorder()
	req, _ := http.NewRequest(http.MethodPost, "/event", bytes.NewBuffer(buf))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("event failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/likes", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get likes failed: %d", w.Code)
	}

	buf, _ = json.Marshal(map[string]string{"product_id": "prod_200", "text": "Awesome!"})
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/comment", bytes.NewBuffer(buf))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusCreated && w.Code != http.StatusOK {
		t.Fatalf("post comment failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodGet, "/product/prod_200/comments", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("get product comments failed: %d", w.Code)
	}

	var res struct {
		Comments []models.Comment `json:"comments"`
	}
	json.Unmarshal(w.Body.Bytes(), &res)
	if len(res.Comments) == 0 {
		t.Fatal("expected comment")
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, fmt.Sprintf("/comment/%d", res.Comments[0].ID), nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("delete comment failed: %d", w.Code)
	}
}
