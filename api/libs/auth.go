package libs

import (
	"api/config"
	"api/models"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v4"
	"gorm.io/gorm"
)

var (
	issuer      = "tokio"
	access_exp  = 30 * time.Second
	refresh_exp = 90 * 24 * time.Hour
)

func getSecret() []byte {
	return []byte(config.Get().JWTSecret)
}

type Claims struct {
	UserID string `json:"uid"`
	Role   string `json:"role,omitempty"`
	jwt.RegisteredClaims
}

func GetJwt(uid string, role string) (access, refresh string, err error) {
	now := time.Now()
	acc := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		Role:   role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(access_exp)),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    issuer,
		},
	})
	ref := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		Role:   role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(refresh_exp)), // 90 days
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    issuer,
		},
	})
	secret := getSecret()
	access, err = acc.SignedString(secret)
	if err != nil {
		return "", "", err
	}
	refresh, err = ref.SignedString(secret)
	if err != nil {
		return "", "", err
	}
	return access, refresh, nil
}

func ParseJwt(tok string) (*Claims, error) {
	claims := &Claims{}
	t, err := jwt.ParseWithClaims(tok, claims, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return getSecret(), nil
	})
	if err != nil || !t.Valid {
		return nil, err
	}
	return claims, nil
}

func CreateSession(db *gorm.DB, userID uint, refresh, ua string) error {
	h := sha256.Sum256([]byte(refresh))
	session := models.Session{
		UserID:       userID,
		RefreshToken: hex.EncodeToString(h[:]),
		UserAgent:    ua,
		ExpiresAt:    time.Now().Add(90 * 24 * time.Hour),
	}
	return db.Create(&session).Error
}
