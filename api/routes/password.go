package routes

import (
	"api/config"
	"api/models"
	"bytes"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

var resendClient = &http.Client{Timeout: 1 * time.Minute}

func ForgotPassword(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var in struct {
		Email string `json:"email" binding:"required,email"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))

	var user models.User
	if err := db.Where("email = ?", in.Email).First(&user).Error; err != nil {
		ctx.JSON(http.StatusOK, gin.H{"message": "If an account exists, an OTP has been sent."})
		return
	}

	db.Where("user_id = ?", user.ID).Delete(&models.PasswordResetToken{})

	const chars = "0123456789"
	b := make([]byte, 6)
	otp := "321123"
	if _, err := rand.Read(b); err == nil {
		for i := range b {
			b[i] = chars[b[i]%10]
		}
		otp = string(b)
	}

	pt := models.PasswordResetToken{
		UserID:    user.ID,
		OTP:       otp,
		ExpiresAt: time.Now().Add(15 * time.Minute),
	}
	if err := db.Create(&pt).Error; err != nil {
		slog.Error("Failed to save password reset token", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to generate reset token"})
		return
	}

	cfg := config.Get()

	payload := map[string]any{
		"from":    "Tokio <no-reply@trytokio.in>",
		"to":      []string{user.Email},
		"subject": "Reset your password - Tokio",
		"html": fmt.Sprintf(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your password</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background-color:#f5f5f5;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08);">
          <tr>
            <td style="background-color:#000000;padding:28px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-size:28px;font-weight:900;color:#ffffff;letter-spacing:-0.5px;">
                    tokio<span style="color:#FF006E;">.</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:36px 32px 24px;">
              <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#171717;line-height:1.3;">
                Reset your password
              </h1>
              <p style="margin:0 0 8px;font-size:15px;color:#525252;line-height:1.6;">
                Hey %s,
              </p>
              <p style="margin:0 0 24px;font-size:15px;color:#525252;line-height:1.6;">
                We received a request to reset your password. Use the code below to set a new password.
              </p>
              <div style="background-color:#f4f4f5;border-radius:8px;padding:20px;text-align:center;margin:0 0 28px;">
                <span style="font-size:32px;font-weight:700;letter-spacing:4px;color:#171717;">%s</span>
              </div>
              <p style="margin:0 0 16px;font-size:13px;color:#737373;line-height:1.6;">
                This code will expire in <strong>15 minutes</strong>. If you didn't request a password reset, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 28px;background-color:#fafafa;">
              <p style="margin:0 0 4px;font-size:12px;color:#a3a3a3;line-height:1.6;">
                Tokio — Your AI Fashion Stylist.
              </p>
              <p style="margin:0;font-size:12px;color:#a3a3a3;line-height:1.6;">
                <a href="https://trytokio.in" style="color:#a3a3a3;text-decoration:none;">trytokio.in</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`, user.Name, otp),
	}

	body, err := json.Marshal(payload)
	if err != nil {
		slog.Error("Failed to marshal email payload", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to send email"})
		return
	}

	req, err := http.NewRequest("POST", "https://api.resend.com/emails", bytes.NewBuffer(body))
	if err != nil {
		slog.Error("Failed to create email request", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to send email"})
		return
	}
	req.Header.Set("Authorization", "Bearer "+cfg.ResendAPIKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := resendClient.Do(req)
	if err != nil || resp.StatusCode != http.StatusOK {
		status := 0
		if resp != nil {
			status = resp.StatusCode
			resp.Body.Close()
		}
		slog.Error("Failed to send email via resend API", "error", err, "status", status)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to send email"})
		return
	}
	resp.Body.Close()

	ctx.JSON(http.StatusOK, gin.H{"message": "If an account exists, an OTP has been sent."})
}

func ResetPassword(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var in struct {
		Email    string `json:"email" binding:"required,email"`
		OTP      string `json:"otp" binding:"required,len=6"`
		Password string `json:"password" binding:"required,min=8"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))

	var user models.User
	if err := db.Where("email = ?", in.Email).First(&user).Error; err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid or expired OTP"})
		return
	}

	var pt models.PasswordResetToken
	if err := db.Where("user_id = ? AND otp = ?", user.ID, in.OTP).First(&pt).Error; err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid or expired OTP"})
		return
	}

	if time.Now().After(pt.ExpiresAt) {
		db.Delete(&pt)
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid or expired OTP"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		slog.Error("hash_err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "hash failed"})
		return
	}

	if err := db.Model(&user).Update("password", string(hash)).Error; err != nil {
		slog.Error("password update err", "err", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update password"})
		return
	}

	db.Delete(&pt)

	// Invalidate all existing sessions
	db.Where("user_id = ?", user.ID).Delete(&models.Session{})

	ctx.JSON(http.StatusOK, gin.H{"message": "password reset successfully"})
}
