package libs

import (
	"api/models"
	"context"
	"errors"

	"gorm.io/datatypes"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Ledger struct {
	db *gorm.DB
}

func NewLedger(db *gorm.DB) *Ledger {
	return &Ledger{db: db}
}

// Spend atomically debits the feature's cost from the user's wallet.
// Returns false (not an error) when the balance is insufficient — callers
// should surface a 402, not a 500, in that case.
func (l *Ledger) Spend(uid uint, featureKey string) (bool, error) {
	var feat models.Feature
	if err := l.db.Where("key = ? AND active = ?", featureKey, true).First(&feat).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return false, nil
		}
		return false, err
	}

	var sufficient bool
	err := l.db.Transaction(func(tx *gorm.DB) error {
		var w models.Wallet
		// SELECT FOR UPDATE prevents a concurrent Spend from reading a stale balance.
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("user_id = ?", uid).First(&w).Error; err != nil {
			return err
		}
		if w.Balance < feat.CostPerUse {
			return nil
		}
		w.Balance -= feat.CostPerUse
		sufficient = true
		if err := tx.Save(&w).Error; err != nil {
			return err
		}
		return tx.Create(&models.Transaction{
			UserID: &uid,
			Delta:  -feat.CostPerUse,
			Kind:   "spend",
			Ref:    featureKey,
		}).Error
	})
	return sufficient, err
}

// Refund reverses a Spend — call this when the downstream action fails after
// credits were already deducted.
func (l *Ledger) Refund(uid uint, featureKey string) error {
	// Use background context to ensure refunds process even if HTTP context is canceled
	db := l.db.WithContext(context.Background())

	var feat models.Feature
	if err := db.Where("key = ?", featureKey).First(&feat).Error; err != nil {
		return err
	}

	return db.Transaction(func(tx *gorm.DB) error {
		var w models.Wallet
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("user_id = ?", uid).First(&w).Error; err != nil {
			return err
		}
		w.Balance += feat.CostPerUse
		if err := tx.Save(&w).Error; err != nil {
			return err
		}
		return tx.Create(&models.Transaction{
			UserID: &uid,
			Delta:  feat.CostPerUse,
			Kind:   "refund",
			Ref:    featureKey,
		}).Error
	})
}

// SpendTokens atomically debits calculated credits after an LLM invocation completes.
// Stores token usage in Metadata for cost breakdown UI.
func (l *Ledger) SpendTokens(uid uint, creditCost float64, ref string, metadata []byte) error {
	return l.db.Transaction(func(tx *gorm.DB) error {
		var w models.Wallet
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("user_id = ?", uid).First(&w).Error; err != nil {
			return err
		}
		w.Balance -= creditCost
		if err := tx.Save(&w).Error; err != nil {
			return err
		}
		return tx.Create(&models.Transaction{
			UserID:   &uid,
			Delta:    -creditCost,
			Kind:     "spend_tokens",
			Ref:      ref,
			Metadata: datatypes.JSON(metadata),
		}).Error
	})
}

// Grant credits to a user's wallet. Accepts an existing tx so callers can
// include it in a larger atomic operation (e.g. registration, IAP purchase).
// Creates the wallet row if it doesn't exist yet.
func Grant(tx *gorm.DB, uid uint, amount float64, kind string, ref string) error {
	if err := tx.Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "user_id"}},
		DoUpdates: clause.Assignments(map[string]any{
			"balance": gorm.Expr("wallets.balance + ?", amount),
		}),
	}).Create(&models.Wallet{UserID: uid, Balance: amount}).Error; err != nil {
		return err
	}
	return tx.Create(&models.Transaction{
		UserID: &uid,
		Delta:  amount,
		Kind:   kind,
		Ref:    ref,
	}).Error
}
