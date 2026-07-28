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
)

func TestCommentAndFeedIntegration(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := setupFullAppRouter(db)

	u := testutil.CreateTestUser(db, "social@tokio.app", "user")
	acc, _, _ := libs.GetJwt(&u)

	st := testutil.CreateTestStore(db, "social-store.com")
	_ = testutil.CreateTestProduct(db, st.ID, "prod_200")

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
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("unauthorized comment post should fail: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodPost, "/comment", bytes.NewBufferString("{bad}"))
	req.Header.Set("Authorization", "Bearer "+acc)
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid comment json, got: %d", w.Code)
	}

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
	if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
		t.Fatalf("failed to unmarshal comments: %v", err)
	}
	if len(res.Comments) == 0 {
		t.Fatal("expected comment")
	}

	u2 := testutil.CreateTestUser(db, "other@tokio.app", "user")
	acc2, _, _ := libs.GetJwt(&u2)
	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, fmt.Sprintf("/comment/%d", res.Comments[0].ID), nil)
	req.Header.Set("Authorization", "Bearer "+acc2)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusNotFound && w.Code != http.StatusForbidden {
		t.Fatalf("expected 404 or 403 when deleting another user's comment, got: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, fmt.Sprintf("/comment/%d", res.Comments[0].ID), nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("delete comment failed: %d", w.Code)
	}

	w = httptest.NewRecorder()
	req, _ = http.NewRequest(http.MethodDelete, "/comment/999999", nil)
	req.Header.Set("Authorization", "Bearer "+acc)
	r.ServeHTTP(w, req)
	if w.Code != http.StatusNotFound && w.Code != http.StatusOK {
	}
}
