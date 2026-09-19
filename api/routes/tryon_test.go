package routes

import (
	"api/models"
	"api/testutil"
	"bytes"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestTryOnErrors(t *testing.T) {
	db := testutil.SetupTestDB(t)

	st := models.Store{Domain: "tryon-store.com", Name: "TryOn Store"}
	if err := db.Create(&st).Error; err != nil {
		t.Fatalf("failed to create store: %v", err)
	}

	vec := testutil.ZeroEmbedding()
	p1 := models.Product{
		ID:           "tryon-prod-clothing",
		Title:        "Cotton Shirt",
		Price:        49.99,
		Category:     "Tops",
		Status:       "Published",
		URL:          "http://example.com/t1",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		Images:       []byte(`["http://example.com/shirt.jpg"]`),
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	p2 := models.Product{
		ID:           "tryon-prod-shoes",
		Title:        "Running Shoes",
		Price:        89.99,
		Category:     "Footwear",
		Status:       "Published",
		URL:          "http://example.com/t2",
		Available:    true,
		FetchAt:      time.Now(),
		StoreID:      st.ID,
		Images:       []byte(`["http://example.com/shoes.jpg"]`),
		ImgEmbedding: vec,
		TxtEmbedding: vec,
	}
	db.Create(&p1)
	db.Create(&p2)

	r := gin.New()
	r.POST("/tryon", func(ctx *gin.Context) {
		ctx.Set("db", db)
		if uid := ctx.GetHeader("X-Test-UID"); uid != "" {
			ctx.Set("uid", uid)
		}
		TryOn(ctx)
	})

	t.Run("unauthenticated user", func(t *testing.T) {
		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/tryon", nil)
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("missing user_image file", func(t *testing.T) {
		buf := &bytes.Buffer{}
		mw := multipart.NewWriter(buf)
		_ = mw.WriteField("product_id", p1.ID)
		mw.Close()

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/tryon", buf)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set("X-Test-UID", "123")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("missing product_id field", func(t *testing.T) {
		buf := &bytes.Buffer{}
		mw := multipart.NewWriter(buf)
		part, _ := mw.CreateFormFile("user_image", "test.jpg")
		part.Write([]byte("fake image content"))
		mw.Close()

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/tryon", buf)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set("X-Test-UID", "123")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("non-existent product_id", func(t *testing.T) {
		buf := &bytes.Buffer{}
		mw := multipart.NewWriter(buf)
		_ = mw.WriteField("product_id", "non-existent-id")
		part, _ := mw.CreateFormFile("user_image", "test.jpg")
		part.Write([]byte("fake image content"))
		mw.Close()

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/tryon", buf)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set("X-Test-UID", "123")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Errorf("expected status 404, got %d", w.Code)
		}
	})

	t.Run("unsupported product category", func(t *testing.T) {
		buf := &bytes.Buffer{}
		mw := multipart.NewWriter(buf)
		_ = mw.WriteField("product_id", p2.ID)
		part, _ := mw.CreateFormFile("user_image", "test.jpg")
		part.Write([]byte("fake image content"))
		mw.Close()

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/tryon", buf)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set("X-Test-UID", "123")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})

	t.Run("fal 422 surfaces a user-friendly photo error", func(t *testing.T) {
		buf := &bytes.Buffer{}
		mw := multipart.NewWriter(buf)
		_ = mw.WriteField("product_id", p1.ID)
		part, _ := mw.CreateFormFile("user_image", "corrupt.png")
		part.Write([]byte("not a valid image format"))
		mw.Close()

		w := httptest.NewRecorder()
		req, _ := http.NewRequest("POST", "/tryon", buf)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set("X-Test-UID", "123")
		r.ServeHTTP(w, req)

		if w.Code != http.StatusBadRequest {
			t.Errorf("expected status 400, got %d", w.Code)
		}
	})
}
