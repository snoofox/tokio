package tests

import (
	"api/routes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestSearch_EmptyQuery(t *testing.T) {
	clearUsers()

	user := createTestUser("search@example.com", "password123")
	access, _, _ := getTestJwt(user.ID)

	createTestProduct("Shirt A", "Shirts", 10.0)
	createTestProduct("Shirt B", "Shirts", 20.0)

	r := setupProtectedRouter()
	r.Match([]string{"GET", "POST"}, "/search", routes.Search)

	req := httptest.NewRequest(http.MethodGet, "/search?q=", nil)
	req.Header.Set("Authorization", "Bearer "+access)
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	products := resp["products"].([]any)
	assert.Equal(t, 0, len(products), "Products should be empty for empty search query")
}

func TestSearch_WithQuery(t *testing.T) {
	clearUsers()

	user := createTestUser("search2@example.com", "password123")
	access, _, _ := getTestJwt(user.ID)

	createTestProduct("Matching Shirt", "Shirts", 10.0)
	createTestProduct("Other Item", "Pants", 20.0)

	r := setupProtectedRouter()
	r.Match([]string{"GET", "POST"}, "/search", routes.Search)

	req := httptest.NewRequest(http.MethodGet, "/search?q=Matching", nil)
	req.Header.Set("Authorization", "Bearer "+access)
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	products := resp["products"].([]any)
	assert.Equal(t, 1, len(products), "Should find one matching product")
}
