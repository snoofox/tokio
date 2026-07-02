package libs

import (
	"context"
	"log/slog"
	"math"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

var actionWeight = map[string]float64{
	"like":    1.0,
	"comment": 1.5,
	"dislike": -0.5,
	"view":    0.1,
}

// EmbedScheduler debounces user embedding rebuilds. When Schedule is called, it
// waits for 'delay' of inactivity before running the build. Rapid bursts of events
// collapse into a single rebuild rather than hammering Qdrant on every interaction.
type EmbedScheduler struct {
	mu    sync.Mutex
	work  map[uint64]*time.Timer
	delay time.Duration
	qd    *qdrant.Client
	db    *gorm.DB
}

func NewEmbedScheduler(qd *qdrant.Client, db *gorm.DB) *EmbedScheduler {
	return &EmbedScheduler{
		work:  make(map[uint64]*time.Timer),
		delay: 30 * time.Second,
		qd:    qd,
		db:    db,
	}
}

// Schedule enqueues an embedding rebuild for uid. If one is already pending, the
// timer resets — so a burst of likes produces exactly one rebuild after 30s of quiet.
// Only like, dislike, and comment trigger a rebuild; views are too weak a signal.
func (s *EmbedScheduler) Schedule(uid uint64, action string) {
	// Views are tracked in the log for embedding weight but don't trigger a rebuild
	// on their own — only explicit reactions signal a meaningful taste change.
	if action != "like" && action != "dislike" && action != "comment" {
		return
	}

	s.mu.Lock()
	// Stop-and-replace instead of Reset: Reset on an already-fired AfterFunc timer
	// reschedules the closure, which would then run a second spurious build.
	if t, ok := s.work[uid]; ok {
		t.Stop()
		slog.Debug("embed: timer reset", "uid", uid, "action", action, "delay", s.delay)
	} else {
		slog.Debug("embed: timer set", "uid", uid, "action", action, "delay", s.delay)
	}
	s.work[uid] = time.AfterFunc(s.delay, func() {
		s.mu.Lock()
		delete(s.work, uid)
		s.mu.Unlock()
		slog.Info("embed: starting rebuild", "uid", uid)
		buildEmbedding(context.Background(), s.qd, s.db, uid)
	})
	s.mu.Unlock()
}

func buildEmbedding(ctx context.Context, qd *qdrant.Client, db *gorm.DB, uid uint64) {
	if qd == nil {
		return
	}
	var evts []struct {
		ProductID string
		Action    string
	}
	if err := db.WithContext(ctx).
		Raw(`
			SELECT product_id, action, MAX(created_at) AS last_at
			FROM events
			WHERE user_id = ?
			GROUP BY product_id, action
			ORDER BY last_at DESC
			LIMIT 100`, uid).
		Scan(&evts).Error; err != nil {
		slog.Error("embed: db query failed", "uid", uid, "err", err)
		return
	}
	if len(evts) == 0 {
		slog.Warn("embed: no events", "uid", uid)
		return
	}

	// productUUID deduplicates and caches the SHA1 UUID per product so it's
	// computed once here and reused in the weighted average loop below.
	productUUID := make(map[string]string, len(evts))
	qids := make([]*qdrant.PointId, 0, len(evts))
	for _, e := range evts {
		if _, exists := productUUID[e.ProductID]; exists {
			continue
		}
		u5 := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(e.ProductID)).String()
		productUUID[e.ProductID] = u5
		qids = append(qids, qdrant.NewIDUUID(u5))
	}

	pts, err := qd.Get(ctx, &qdrant.GetPoints{
		CollectionName: "products",
		Ids:            qids,
		WithVectors:    qdrant.NewWithVectors(true),
	})
	if err != nil {
		slog.Error("embed: qdrant get failed", "uid", uid, "err", err)
		return
	}
	if len(pts) == 0 {
		slog.Warn("embed: no product vectors found", "uid", uid, "products_queried", len(qids))
		return
	}

	vecByID := make(map[string][]float32, len(pts))
	for _, pt := range pts {
		uuidStr := pt.Id.GetUuid()
		if uuidStr == "" {
			continue
		}
		named := pt.GetVectors().GetVectors().GetVectors()
		if v, ok := named["img"]; ok {
			vecByID[uuidStr] = v.GetDense().GetData()
		}
	}

	var dim int
	for _, v := range vecByID {
		dim = len(v)
		break
	}
	if dim == 0 {
		slog.Warn("embed: no img vectors in response", "uid", uid, "points_returned", len(pts))
		return
	}

	avg := make([]float64, dim)
	totalW := 0.0
	for _, e := range evts {
		w := actionWeight[e.Action]
		if w == 0 {
			continue
		}
		vec, ok := vecByID[productUUID[e.ProductID]]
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

	// L2-normalize so cosine similarity in Qdrant works correctly.
	norm := 0.0
	out := make([]float32, dim)
	for j := range avg {
		avg[j] /= totalW
		norm += avg[j] * avg[j]
	}
	norm = math.Sqrt(norm)
	if norm == 0 {
		return
	}
	for j := range avg {
		out[j] = float32(avg[j] / norm)
	}

	if _, err := qd.Upsert(ctx, &qdrant.UpsertPoints{
		CollectionName: "users",
		Points: []*qdrant.PointStruct{{
			Id:      qdrant.NewIDNum(uid),
			Vectors: qdrant.NewVectorsDense(out),
		}},
	}); err != nil {
		slog.Error("embed: upsert failed", "uid", uid, "err", err)
		return
	}
	slog.Info("embed: user vector updated", "uid", uid, "events", len(evts))
}
