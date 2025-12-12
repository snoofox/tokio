package util

import (
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

var (
	secret = []byte(os.Getenv("JWT_SECRET"))
	issuer = "tokio"
)

type Claims struct {
	UserID string `json:"uid"`
	jwt.RegisteredClaims
}

func GetJwt(uid string) (access, refresh string, err error) {
	now := time.Now()
	acc := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(1 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    issuer,
		},
	})
	ref := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(90 * 24 * time.Hour)), // 90 days
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    issuer,
		},
	})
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
		return secret, nil
	})
	if err != nil || !t.Valid {
		return nil, err
	}
	return claims, nil
}
