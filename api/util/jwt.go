package util

import (
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

var (
	issuer      = "tokio"
	access_exp  = 60 * time.Minute
	refresh_exp = 90 * 24 * time.Hour
)

func getSecret() []byte {
	s := os.Getenv("JWT_SECRET")
	if s == "" {
		return []byte("default-secret-do-not-use-in-prod")
	}
	return []byte(s)
}

type Claims struct {
	UserID string `json:"uid"`
	jwt.RegisteredClaims
}

func GetJwt(uid string) (access, refresh string, err error) {
	now := time.Now()
	acc := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(access_exp)),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    issuer,
		},
	})
	ref := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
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
		return getSecret(), nil
	})
	if err != nil || !t.Valid {
		return nil, err
	}
	return claims, nil
}

func GetAccessToken(uid string) (string, error) {
	now := time.Now()
	acc := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: uid,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(now.Add(access_exp)),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    issuer,
		},
	})
	return acc.SignedString(getSecret())
}
