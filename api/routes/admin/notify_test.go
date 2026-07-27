package admin

import (
	"api/models"
	"api/testutil"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSendNotification(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u1 := models.User{
		Name:   "Notif User 1",
		Email:  "notif1@example.com",
		Notify: true,
	}
	u2 := models.User{
		Name:   "Notif User 2",
		Email:  "notif2@example.com",
		Notify: false,
	}
	db.Create(&u1)
	db.Create(&u2)
	db.Model(&u2).Update("notify", false)

	r := testutil.SetupRouter(db)
	r.POST("/admin/notify", SendNotification(nil))

	t.Run("invalid input", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/notify", bytes.NewBufferString("{}"))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected 400, got %d", w.Code)
		}
	})

	t.Run("user not found", func(t *testing.T) {
		body := map[string]any{
			"userId": 99999,
			"title":  "Test",
			"body":   "Test Body",
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/notify", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected 404, got %d", w.Code)
		}
	})

	t.Run("user disabled notifications", func(t *testing.T) {
		body := map[string]any{
			"userId": u2.ID,
			"title":  "Test",
			"body":   "Test Body",
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/notify", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected 400, got %d", w.Code)
		}
	})

	t.Run("no tokens found for broad notification", func(t *testing.T) {
		body := map[string]any{
			"userId": 0,
			"title":  "Broadcast",
			"body":   "Broadcast Body",
		}
		b, _ := json.Marshal(body)
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/admin/notify", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Errorf("expected 200, got %d", w.Code)
		}
	})
}
