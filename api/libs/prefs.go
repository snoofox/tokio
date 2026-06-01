package libs

import (
	"api/models"
	"context"
	"log/slog"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
	"sync"
)

var (
	mu     sync.Mutex
	scores = make(map[uint64]float64)

	weights = map[string]float64{
		"like":    1.0,
		"review":  1.5,
		"comment": 1.5,
		"view":    0.1,
		"dislike": -0.5,
	}
)

func UpdateUserPref(ctx context.Context, q *qdrant.Client, db *gorm.DB, uid uint64, action string) {
	w := weights[action]
	if w == 0 {
		return
	}

	var user models.User
	if err := db.WithContext(ctx).Select("prefs_embedded_at").First(&user, uid).Error; err != nil {
		return
	}

	threshold := 1.0
	if user.PrefsEmbeddedAt != nil {
		threshold = 5.0
	}

	mu.Lock()
	scores[uid] += math.Abs(w)
	if scores[uid] < threshold {
		mu.Unlock()
		return
	}
	delete(scores, uid) // Delete key to prevent memory leak once threshold is reached
	mu.Unlock()

	var evts []struct {
		ProductID string
		Action    string
	}
	if err := db.WithContext(ctx).
		Raw(`SELECT product_id, action FROM events WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`, uid).
		Scan(&evts).Error; err != nil || len(evts) == 0 {
		return
	}

	qids := make([]*qdrant.PointId, 0, len(evts)*2)
	idMap := make(map[string]string) // UUID string -> Original ProductID

	for _, e := range evts {
		u5 := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(e.ProductID)).String()

		qids = append(qids, qdrant.NewIDUUID(u5))
		idMap[u5] = e.ProductID
	}

	pts, err := q.Get(ctx, &qdrant.GetPoints{
		CollectionName: "products",
		Ids:            qids,
		WithVectors:    qdrant.NewWithVectors(true),
	})
	if err != nil {
		slog.Error("user pref: qdrant get failed", "uid", uid, "err", err)
		return
	}
	if len(pts) == 0 {
		slog.Warn("user pref: no product vectors found", "uid", uid, "qids_tried", len(qids))
		return
	}

	vecByID := make(map[string][]float32)
	for _, pt := range pts {
		vecs := pt.GetVectors().GetVectors().GetVectors()
		if v, ok := vecs["img"]; ok {
			if uuidStr := pt.Id.GetUuid(); uuidStr != "" {
				vecByID[uuidStr] = v.GetDense().GetData()
			}
		}
	}

	dim := 0
	for _, v := range vecByID {
		dim = len(v)
		break
	}
	if dim == 0 {
		return
	}

	avg := make([]float64, dim)
	totalW := 0.0
	for _, e := range evts {
		w := weights[e.Action]
		if w == 0 {
			continue
		}

		u5 := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(e.ProductID)).String()
		vec, ok := vecByID[u5]
		if !ok {
			vec, ok = vecByID[e.ProductID]
		}

		if !ok {
			continue
		}

		for j, v := range vec {
			avg[j] += float64(v) * w
		}
		totalW += math.Abs(w)
	}

	if totalW == 0 {
		return
	}

	norm := 0.0
	out := make([]float32, dim)
	for j := range avg {
		avg[j] /= totalW
		norm += avg[j] * avg[j]
	}
	norm = math.Sqrt(norm)
	if norm > 0 {
		for j := range avg {
			out[j] = float32(avg[j] / norm)
		}
	}

	if _, err = q.Upsert(ctx, &qdrant.UpsertPoints{
		CollectionName: "users",
		Points: []*qdrant.PointStruct{{
			Id:      qdrant.NewIDNum(uid),
			Vectors: qdrant.NewVectorsDense(out),
		}},
	}); err != nil {
		slog.Error("user pref upsert failed", "uid", uid, "err", err)
		return
	}

	now := time.Now()
	db.WithContext(ctx).Model(&models.User{}).Where("id = ?", uid).Update("prefs_embedded_at", now)
}
