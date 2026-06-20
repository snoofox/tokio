package routes

import (
	"fmt"
	"net/http"
	"strconv"

	"api/utils"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

func SimilarProducts(qd *qdrant.Client) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		db := ctx.MustGet("db").(*gorm.DB)
		pid := ctx.Param("id")
		qid := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(pid)).String()

		page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
		if page < 1 {
			page = 1
		}
		lim := uint64(20)
		off := uint64((page - 1) * 20)

		reqCtx := ctx.Request.Context()

		var must []*qdrant.Condition
		cat := ctx.DefaultQuery("category", ctx.PostForm("category"))
		gen := utils.NormalizeGender(ctx.DefaultQuery("gender", ctx.PostForm("gender")))

		if gen != "" && gen != "All" {
			must = append(must, qdrant.NewMatchKeywords("gender", gen))
		}
		if cat != "" && cat != "All" {
			must = append(must, qdrant.NewMatchKeywords("category", cat))
		}

		minPStr := ctx.DefaultQuery("min_price", ctx.PostForm("min_price"))
		maxPStr := ctx.DefaultQuery("max_price", ctx.PostForm("max_price"))
		if minPStr != "" || maxPStr != "" {
			rng := &qdrant.Range{}
			if minPStr != "" {
				if p_val, err := strconv.ParseFloat(minPStr, 64); err == nil && p_val >= 0 {
					rng.Gte = qdrant.PtrOf(p_val)
				}
			}
			if maxPStr != "" {
				if p_val, err := strconv.ParseFloat(maxPStr, 64); err == nil && p_val > 0 {
					rng.Lte = qdrant.PtrOf(p_val)
				}
			}
			if rng.Gte != nil || rng.Lte != nil {
				must = append(must, qdrant.NewRange("price", rng))
			}
		}

		mustNot := []*qdrant.Condition{
			qdrant.NewHasID(qdrant.NewIDUUID(qid)),
		}

		filter := &qdrant.Filter{
			Must:    must,
			MustNot: mustNot,
		}

		prodPt, err := qd.Get(reqCtx, &qdrant.GetPoints{
			CollectionName: "products",
			Ids:            []*qdrant.PointId{qdrant.NewIDUUID(qid)},
			WithVectors:    qdrant.NewWithVectors(true),
		})
		if err != nil || len(prodPt) == 0 {
			ctx.JSON(http.StatusNotFound, gin.H{"error": "product vector not found"})
			return
		}

		namedVecs := prodPt[0].Vectors.GetVectors()
		if namedVecs == nil || namedVecs.Vectors == nil || namedVecs.Vectors["img"] == nil {
			ctx.JSON(http.StatusNotFound, gin.H{"error": "product vector empty"})
			return
		}
		vec := namedVecs.Vectors["img"]
		dense := vec.GetDenseVector()
		if dense == nil || len(dense.Data) == 0 {
			ctx.JSON(http.StatusNotFound, gin.H{"error": "dense vector missing"})
			return
		}

		pts, err := qd.Query(reqCtx, &qdrant.QueryPoints{
			CollectionName: "products",
			Query: qdrant.NewQueryNearest(
				qdrant.NewVectorInputDense(dense.Data),
			),
			Using:       qdrant.PtrOf("img"),
			Filter:      filter,
			Limit:       &lim,
			Offset:      &off,
			WithPayload: qdrant.NewWithPayload(true),
		})

		if err != nil {
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "similarity search failed"})
			return
		}

		ids := make([]string, 0, len(pts))
		for _, pt := range pts {
			if pt.Payload != nil {
				if qid, ok := pt.Payload["pid"]; ok {
					ids = append(ids, qid.GetStringValue())
				}
			}
		}

		var res []SearchResponse
		if len(ids) > 0 {
			var results []SearchResult
			query := `
			SELECT p.id, p.title, p.brand, s.name as store_name, s.domain as store_domain, p.price, p.currency, p.category, p.fabric, COALESCE(p.images->>0, '') as image
			FROM products p
			LEFT JOIN stores s ON p.store_id = s.id
			JOIN unnest(?::text[]) WITH ORDINALITY AS t(id, ord) ON p.id = t.id
			WHERE p.deleted_at IS NULL
			ORDER BY t.ord
			`
			if err := db.Raw(query, pq.Array(ids)).Scan(&results).Error; err != nil {
				ctx.JSON(http.StatusInternalServerError, gin.H{"error": "db query failed"})
				return
			}

			res = make([]SearchResponse, len(results))
			for i, r := range results {
				res[i] = SearchResponse{
					ID:          r.ID,
					Title:       r.Title,
					Brand:       r.Brand,
					StoreName:   r.StoreName,
					StoreDomain: r.StoreDomain,
					Price:       fmt.Sprintf("%.2f", r.Price),
					Currency:    r.Currency,
					Category:    r.Category,
					Fabric:      r.Fabric,
					Image:       utils.ProxyImageURL(r.Image),
				}
			}
		} else {
			res = []SearchResponse{}
		}

		ctx.JSON(http.StatusOK, gin.H{
			"products": res,
			"page":     page,
			"next":     len(pts) == int(lim),
		})
	}
}
