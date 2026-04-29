package util

import (
	"context"
	"log/slog"
	"math"
	"sync"

	"github.com/google/uuid"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

var (
	mu     sync.Mutex
	scores = make(map[uint64]float64)
	known  = make(map[uint64]bool)

	weights = map[string]float64{
		"like":    1.0,
		"review":  1.5,
		"comment": 1.5,
		"view":    0.1,
		"dislike": -0.5,
	}
)

func UpdateUserPref(ctx context.Context, q *qdrant.Client, db *gorm.DB, uid uint64, action string) {
	mu.Lock()
	scores[uid] += math.Abs(weights[action])
	threshold := 1.0
	if known[uid] {
		threshold = 5.0
	}
	if scores[uid] < threshold {
		mu.Unlock()
		return
	}
	scores[uid] = 0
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
				vecByID[uuidStr] = v.GetData()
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

		// Try to find vector for this event
		// 1. Try hashed ID
		u5 := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(e.ProductID)).String()
		vec, ok := vecByID[u5]
		if !ok {
			// 2. Try raw ID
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

	mu.Lock()
	known[uid] = true
	mu.Unlock()
}
