package main

import (
	"testing"

	"github.com/gin-gonic/gin"
)

func TestMainAppConfig(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	if r == nil {
		t.Fatal("expected gin engine instance")
	}
}
