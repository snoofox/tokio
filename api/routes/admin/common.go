package admin

import (
	"encoding/json"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

func GetDB(c *gin.Context) (*gorm.DB, bool) {
	d, ok := c.Get("db")
	if !ok {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db not in context"})
		return nil, false
	}
	return d.(*gorm.DB), true
}

func GetVector(c *gin.Context) (*qdrant.Client, bool) {
	v, ok := c.Get("vector")
	if !ok {
		return nil, false
	}
	q, ok := v.(*qdrant.Client)
	return q, ok
}

func ConvertToJSONB(items []string) datatypes.JSON {
	if len(items) == 0 {
		return nil
	}
	data, _ := json.Marshal(items)
	return data
}
