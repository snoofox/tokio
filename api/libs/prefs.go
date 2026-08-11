package libs

import (
	"api/models"
	"context"
	"log/slog"
	"math"
	"sync"
	"time"

	"github.com/pgvector/pgvector-go"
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
// collapse into a single rebuild rather than hammering Postgres on every interaction.
type EmbedScheduler struct {
	mu    sync.Mutex
	work  map[uint64]*time.Timer
	delay time.Duration
	db    *gorm.DB
}

func NewEmbedScheduler(db *gorm.DB) *EmbedScheduler {
	return &EmbedScheduler{
		work:  make(map[uint64]*time.Timer),
		delay: 30 * time.Second,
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
	var t *time.Timer
	t = time.AfterFunc(s.delay, func() {
		s.mu.Lock()
		// A stale callback (timer already fired when Stop() returned false) must
		// not delete the map entry that now points at a successor timer, nor run
		// a redundant rebuild. Only act if this handle is still the current one.
		current := s.work[uid] == t
		if current {
			delete(s.work, uid)
		}
		s.mu.Unlock()
		if !current {
			return
		}
		slog.Info("embed: starting rebuild", "uid", uid)
		buildEmbedding(context.Background(), s.db, uid)
	})
	s.work[uid] = t
	s.mu.Unlock()
}

func buildEmbedding(ctx context.Context, db *gorm.DB, uid uint64) {
	if db == nil {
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

	pids := make([]string, 0, len(evts))
	for _, e := range evts {
		pids = append(pids, e.ProductID)
	}

	var products []models.Product
	if err := db.WithContext(ctx).Select("id", "img_embedding", "txt_embedding").Where("id IN ?", pids).Find(&products).Error; err != nil {
		slog.Error("embed: db query for products failed", "uid", uid, "err", err)
		return
	}

	vecImgByID := make(map[string][]float32, len(products))
	vecTxtByID := make(map[string][]float32, len(products))
	for _, p := range products {
		if len(p.ImgEmbedding.Slice()) > 0 {
			vecImgByID[p.ID] = p.ImgEmbedding.Slice()
		}
		if len(p.TxtEmbedding.Slice()) > 0 {
			vecTxtByID[p.ID] = p.TxtEmbedding.Slice()
		}
	}

	if len(vecImgByID) == 0 && len(vecTxtByID) == 0 {
		slog.Warn("embed: no product vectors found", "uid", uid, "products_queried", len(pids))
		return
	}

	var dimImg, dimTxt int
	for _, v := range vecImgByID {
		dimImg = len(v)
		break
	}
	for _, v := range vecTxtByID {
		dimTxt = len(v)
		break
	}

	avgImg := make([]float64, dimImg)
	avgTxt := make([]float64, dimTxt)
	totalWImg := 0.0
	totalWTxt := 0.0

	for _, e := range evts {
		w := actionWeight[e.Action]
		if w == 0 {
			continue
		}
		if vec, ok := vecImgByID[e.ProductID]; ok {
			for j, v := range vec {
				avgImg[j] += float64(v) * w
			}
			totalWImg += math.Abs(w)
		}
		if vec, ok := vecTxtByID[e.ProductID]; ok {
			for j, v := range vec {
				avgTxt[j] += float64(v) * w
			}
			totalWTxt += math.Abs(w)
		}
	}

	outImg := make([]float32, dimImg)
	if totalWImg > 0 {
		norm := 0.0
		for j := range avgImg {
			avgImg[j] /= totalWImg
			norm += avgImg[j] * avgImg[j]
		}
		norm = math.Sqrt(norm)
		if norm > 0 {
			for j := range avgImg {
				outImg[j] = float32(avgImg[j] / norm)
			}
		}
	}

	outTxt := make([]float32, dimTxt)
	if totalWTxt > 0 {
		norm := 0.0
		for j := range avgTxt {
			avgTxt[j] /= totalWTxt
			norm += avgTxt[j] * avgTxt[j]
		}
		norm = math.Sqrt(norm)
		if norm > 0 {
			for j := range avgTxt {
				outTxt[j] = float32(avgTxt[j] / norm)
			}
		}
	}

	updates := map[string]any{}
	if len(outImg) > 0 {
		updates["img_embedding"] = pgvector.NewHalfVector(outImg)
	}
	if len(outTxt) > 0 {
		updates["txt_embedding"] = pgvector.NewHalfVector(outTxt)
	}

	if len(updates) > 0 {
		if err := db.WithContext(ctx).Model(&models.User{}).Where("id = ?", uid).Updates(updates).Error; err != nil {
			slog.Error("embed: upsert failed", "uid", uid, "err", err)
			return
		}
	}
	slog.Info("embed: user vector updated", "uid", uid, "events", len(evts))
}
