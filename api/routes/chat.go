package routes

import (
	"api/models"
	"api/util"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

func GetConversations(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := convertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}

	var convs []models.Conversation
	db.Where("user_id = ?", userIDUint).Order("updated_at DESC").Find(&convs)

	type ConvResp struct {
		ID        uint      `json:"id"`
		Title     string    `json:"title"`
		CreatedAt time.Time `json:"createdAt"`
	}
	res := make([]ConvResp, len(convs))
	for i, c := range convs {
		res[i] = ConvResp{ID: c.ID, Title: c.Title, CreatedAt: c.CreatedAt}
	}
	c.JSON(200, res)
}

func GetChatHistory(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := convertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}

	convIDStr := c.Query("id")

	var conv models.Conversation
	if convIDStr != "" {
		id, _ := strconv.Atoi(convIDStr)
		if err := db.Where("id = ? AND user_id = ?", id, userIDUint).First(&conv).Error; err != nil {
			c.JSON(404, gin.H{"error": "Conversation not found"})
			return
		}
	} else {
		// Default to latest
		if err := db.Where("user_id = ?", userIDUint).Last(&conv).Error; err != nil {
			c.JSON(200, gin.H{"messages": []models.Message{}})
			return
		}
	}

	var msgs []models.Message
	db.Where("conversation_id = ?", conv.ID).Order("created_at ASC").Find(&msgs)

	c.JSON(200, gin.H{"messages": msgs, "conversationId": conv.ID})
}

func ClearChatHistory(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := convertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}

	convIDStr := c.Query("id")

	if convIDStr != "" {
		id, _ := strconv.Atoi(convIDStr)
		db.Where("conversation_id = ? AND conversation_id IN (SELECT id FROM conversations WHERE user_id = ?)", id, userIDUint).Delete(&models.Message{})
		c.JSON(200, gin.H{"message": "Chat history cleared"})
	} else {
		c.JSON(400, gin.H{"error": "id required"})
	}
}

func DeleteConversation(c *gin.Context) {
	db := util.GetDB(c)
	userID, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "user not authenticated"})
		return
	}

	userIDUint, err := convertUserID(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid user ID format"})
		return
	}

	convIDStr := c.Param("id") // Get ID from URL parameter

	id, err := strconv.Atoi(convIDStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid conversation ID"})
		return
	}

	// Start a transaction to ensure atomicity
	tx := db.Begin()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start transaction"})
		return
	}

	// Delete associated messages first
	if err := tx.Where("conversation_id = ? AND conversation_id IN (SELECT id FROM conversations WHERE user_id = ?)", id, userIDUint).Delete(&models.Message{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete associated messages"})
		return
	}

	// Then delete the conversation itself
	if err := tx.Where("id = ? AND user_id = ?", id, userIDUint).Delete(&models.Conversation{}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete conversation"})
		return
	}

	tx.Commit()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to commit transaction"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Conversation deleted successfully"})
}

func convertUserID(userID any) (uint, error) {
	switch v := userID.(type) {
	case uint:
		return v, nil
	case string:
		parsedID, err := strconv.ParseUint(v, 10, 32)
		if err != nil {
			return 0, err
		}
		return uint(parsedID), nil
	default:
		return 0, fmt.Errorf("invalid user ID type: %T", v)
	}
}
