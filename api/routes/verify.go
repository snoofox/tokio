package routes

import (
	"api/config"
	"api/libs"
	"api/models"
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"html"
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/hashicorp/golang-lru/v2/expirable"
	"gorm.io/gorm"
)

const verifyCooldown = 60 * time.Second

var rateLimits = expirable.NewLRU[string, time.Time](1_000, nil, verifyCooldown)

func SendVerificationEmail(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	uid, ok := ctx.Get("uid")
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	var user models.User
	if err := db.First(&user, uid).Error; err != nil {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	if user.Verified {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "email already verified"})
		return
	}

	key := fmt.Sprintf("verify:rate:%d", user.ID)
	if lastReq, ok := rateLimits.Get(key); ok {
		remaining := int(verifyCooldown.Seconds() - time.Since(lastReq).Seconds())
		if remaining < 1 {
			remaining = 1
		}
		ctx.JSON(http.StatusTooManyRequests, gin.H{"error": "rate limited", "retry_after": remaining})
		return
	}
	rateLimits.Add(key, time.Now())

	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		slog.Error("Token generation failed", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to generate token"})
		return
	}
	token := hex.EncodeToString(tokenBytes)

	vt := models.VerificationToken{
		UserID:    user.ID,
		Token:     token,
		ExpiresAt: time.Now().Add(24 * time.Hour),
	}

	tx := db.Begin()
	defer tx.Rollback()

	if err := tx.Unscoped().Where("user_id = ?", user.ID).Delete(&models.VerificationToken{}).Error; err != nil {
		slog.Error("Failed to delete old verification tokens", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to process request"})
		return
	}

	if err := tx.Create(&vt).Error; err != nil {
		slog.Error("Failed to save verification token", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create verification"})
		return
	}

	if err := tx.Commit().Error; err != nil {
		slog.Error("Failed to commit verification token", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to process request"})
		return
	}

	cfg := config.Get()
	verifyURL := fmt.Sprintf("%s/verify?token=%s", cfg.FrontendURL, token)

	if err := sendResendEmail(user.Email, user.Name, verifyURL, cfg.ResendAPIKey); err != nil {
		slog.Error("Failed to send verification email", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "failed to send email"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "verification email sent"})
}

func ConfirmEmail(ctx *gin.Context) {
	db := ctx.MustGet("db").(*gorm.DB)
	var in struct {
		Token string `json:"token" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&in); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}

	var vt models.VerificationToken
	if err := db.Where("token = ?", in.Token).First(&vt).Error; err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid or expired token"})
		return
	}

	if time.Now().After(vt.ExpiresAt) {
		db.Unscoped().Delete(&vt)
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Token expired"})
		return
	}

	var user models.User
	if err := db.Where("id = ?", vt.UserID).First(&user).Error; err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "User not found"})
		return
	}

	tx := db.Begin()
	defer tx.Rollback()

	user.Verified = true
	if err := tx.Save(&user).Error; err != nil {
		slog.Error("Failed to verify user", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	if err := tx.Unscoped().Delete(&vt).Error; err != nil {
		slog.Error("Failed to delete token", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	access, refresh, err := libs.GetJwt(&user)
	if err != nil {
		slog.Error("Failed to generate tokens", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	if err := libs.CreateSession(tx, user.ID, refresh, ctx.Request.UserAgent()); err != nil {
		slog.Error("Failed to create session", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	if err := tx.Commit().Error; err != nil {
		slog.Error("Failed to commit verification", "error", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"message": "Email verified successfully",
		"access":  access,
		"refresh": refresh,
	})
}

func sendResendEmail(to, name, verifyURL, apiKey string) error {
	payload := map[string]any{
		"from":    "Tokio <no-reply@trytokio.in>",
		"to":      []string{to},
		"subject": "Verify your email - Tokio",
		"html": fmt.Sprintf(`<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verify your email</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background-color:#f5f5f5;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08);">

          <!-- Header -->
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

          <!-- Body -->
          <tr>
            <td style="padding:36px 32px 24px;">
              <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#171717;line-height:1.3;">
                Verify your email
              </h1>
              <p style="margin:0 0 8px;font-size:15px;color:#525252;line-height:1.6;">
                Hey %s,
              </p>
              <p style="margin:0 0 24px;font-size:15px;color:#525252;line-height:1.6;">
                Thanks for signing up for Tokio. Click the button below to verify your email address and unlock full access to your account.
              </p>

              <!-- CTA Button -->
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                <tr>
                  <td style="border-radius:8px;background-color:#FF006E;">
                    <a href="%s" target="_blank" style="display:inline-block;padding:14px 36px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">
                      Verify Email Address
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 16px;font-size:13px;color:#737373;line-height:1.6;">
                This link will expire in <strong>24 hours</strong>. If you didn't create a Tokio account, you can safely ignore this email.
              </p>

              <!-- Divider -->
              <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                <tr>
                  <td style="border-top:1px solid #e5e5e5;"></td>
                </tr>
              </table>

              <!-- Fallback link -->
              <p style="margin:0;font-size:12px;color:#a3a3a3;line-height:1.6;">
                Button not working? Copy and paste this link into your browser:
              </p>
              <p style="margin:4px 0 0;font-size:12px;color:#FF006E;word-break:break-all;">
                %s
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px 28px;background-color:#fafafa;">
              <p style="margin:0 0 4px;font-size:12px;color:#a3a3a3;line-height:1.6;">
                Tokio — Your AI Fashion Stylist.
              </p>
              <p style="margin:0;font-size:12px;color:#a3a3a3;line-height:1.6;">
                <a href="https://trytokio.in" style="color:#a3a3a3;text-decoration:none;">trytokio.in</a>
                &nbsp;&middot;&nbsp;
                <a href="https://trytokio.in/privacy-policy" style="color:#a3a3a3;text-decoration:none;">Privacy</a>
                &nbsp;&middot;&nbsp;
                <a href="https://trytokio.in/tos" style="color:#a3a3a3;text-decoration:none;">Terms</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`, html.EscapeString(name), verifyURL, verifyURL),
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	req, err := http.NewRequest("POST", "https://api.resend.com/emails", bytes.NewBuffer(body))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 1 * time.Minute}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("resend API returned status %d", resp.StatusCode)
	}

	return nil
}
