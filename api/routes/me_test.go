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

	"github.com/gin-gonic/gin"
)

func TestMe(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:     "Profile User",
		Email:    "profile@example.com",
		Password: "hashedpassword",
		Age:      20,
		Gender:   "male",
		Currency: "USD",
	}
	db.Create(&u)

	r := gin.New()
	r.GET("/me", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		Me(ctx)
	})

	t.Run("success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/me", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var res map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		if res["Name"] != "Profile User" {
			t.Errorf("expected Name 'Profile User', got %v", res["Name"])
		}
	})

	t.Run("not found", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/me", nil)
		req.Header.Set("X-Test-UID", "999999")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected status 404, got %d", w.Code)
		}
	})

	t.Run("invalid user id", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("GET", "/me", nil)
		req.Header.Set("X-Test-UID", "invalid_uid")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}

func TestUpdateMe(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:     "Old Name",
		Email:    "updateme@example.com",
		Password: "hashedpassword",
		Age:      20,
		Gender:   "male",
		Currency: "USD",
	}
	db.Create(&u)

	r := gin.New()
	r.PATCH("/me", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		UpdateMe(ctx)
	})

	t.Run("success", func(t *testing.T) {
		body := map[string]any{
			"name":   "New Name",
			"age":    26,
			"gender": "female",
		}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PATCH", "/me", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var updated models.User
		db.First(&updated, u.ID)
		if updated.Name != "New Name" || updated.Age != 26 || updated.Gender != "female" {
			t.Errorf("user not updated properly: %+v", updated)
		}
	})

	t.Run("invalid gender", func(t *testing.T) {
		body := map[string]any{"gender": "invalid_gender"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PATCH", "/me", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("pics rate limit", func(t *testing.T) {
		uPics := models.User{
			Name:     "Pics User",
			Email:    "pics@example.com",
			Password: "hashedpassword",
		}
		db.Create(&uPics)

		body1 := map[string]any{"pics": []string{"https://example.com/pic1.jpg"}}
		b1, _ := json.Marshal(body1)

		w1 := httptest.NewRecorder()
		req1, _ := http.NewRequest("PATCH", "/me", bytes.NewBuffer(b1))
		req1.Header.Set("Content-Type", "application/json")
		req1.Header.Set("X-Test-UID", fmt.Sprintf("%d", uPics.ID))
		r.ServeHTTP(w1, req1)

		if w1.Code != http.StatusOK {
			t.Fatalf("first pics update failed: %d", w1.Code)
		}

		body2 := map[string]any{"pics": []string{"https://example.com/pic2.jpg"}}
		b2, _ := json.Marshal(body2)

		w2 := httptest.NewRecorder()
		req2, _ := http.NewRequest("PATCH", "/me", bytes.NewBuffer(b2))
		req2.Header.Set("Content-Type", "application/json")
		req2.Header.Set("X-Test-UID", fmt.Sprintf("%d", uPics.ID))
		r.ServeHTTP(w2, req2)

		if w2.Code != http.StatusTooManyRequests {
			t.Errorf("expected status 429 on second pics update, got %d", w2.Code)
		}
	})

	t.Run("not found", func(t *testing.T) {
		body := map[string]any{"name": "Nobody"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PATCH", "/me", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", "999999")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected status 404, got %d", w.Code)
		}
	})

	t.Run("invalid input", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PATCH", "/me", bytes.NewBufferString("invalid json"))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}

func TestUpdatePushToken(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:     "Push User",
		Email:    "push@example.com",
		Password: "hashedpassword",
	}
	db.Create(&u)

	r := gin.New()
	r.PUT("/me/push-token", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		UpdatePushToken(ctx)
	})

	t.Run("success", func(t *testing.T) {
		body := map[string]string{"pushToken": "exponent_push_token_123"}
		b, _ := json.Marshal(body)

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/me/push-token", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var updated models.User
		db.First(&updated, u.ID)
		if updated.PushToken != "exponent_push_token_123" {
			t.Errorf("expected push_token 'exponent_push_token_123', got %q", updated.PushToken)
		}
	})

	t.Run("bad request", func(t *testing.T) {
		b, _ := json.Marshal(map[string]string{})

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("PUT", "/me/push-token", bytes.NewBuffer(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}

func TestDeleteMe(t *testing.T) {
	db := testutil.SetupTestDB(t)

	u := models.User{
		Name:     "Delete User",
		Email:    "delete@example.com",
		Password: "hashedpassword",
	}
	db.Create(&u)

	r := gin.New()
	r.DELETE("/me", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		DeleteMe(ctx)
	})

	t.Run("unauthorized", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/me", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", w.Code)
		}
	})

	t.Run("invalid user id", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/me", nil)
		req.Header.Set("X-Test-UID", "invalid_uid")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("success", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("DELETE", "/me", nil)
		req.Header.Set("X-Test-UID", fmt.Sprintf("%d", u.ID))
		r.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected status 200, got %d: %s", w.Code, w.Body.String())
		}

		var count int64
		db.Model(&models.User{}).Where("id = ?", u.ID).Count(&count)
		if count != 0 {
			t.Errorf("expected user to be deleted, found %d", count)
		}
	})
}
