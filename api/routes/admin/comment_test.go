package admin

import (
	"api/testutil"
	"api/models"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
)

func TestCommentRoutes(t *testing.T) {
	db := testutil.SetupTestDB(t)
	r := testutil.SetupRouter(db)

	r.GET("/admin/comments", GetComments)
	r.DELETE("/admin/comments/:id", DeleteComment)

	u := models.User{Name: "Bob", Email: "bob@example.com"}
	db.Create(&u)

	p := models.Product{ID: "p1", URL: "https://example.com/p1", Title: "Shirt", Currency: "USD", Available: true}
	db.Create(&p)

	c := models.Comment{UserID: u.ID, ProductID: p.ID, Text: "Great product"}
	db.Create(&c)

	t.Run("GetComments", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/admin/comments?userId="+strconv.Itoa(int(u.ID))+"&productId=p1", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})

	t.Run("DeleteComment invalid id", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/admin/comments/invalid", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	})

	t.Run("DeleteComment not found", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/admin/comments/99999", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Fatalf("expected 404, got %d", w.Code)
		}
	})

	t.Run("DeleteComment success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/admin/comments/"+strconv.Itoa(int(c.ID)), nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
	})
}
