package routes

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"

	"api/config"
	"api/util"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"
	"github.com/qdrant/go-client/qdrant"
	"gorm.io/gorm"
)

type SearchResult struct {
	ID       string  `json:"ID"`
	Title    string  `json:"Title"`
	Brand    string  `json:"Brand"`
	Price    float64 `json:"PriceRaw"`
	Currency string  `json:"Currency"`
	Category string  `json:"Category"`
	Fabric   string  `json:"Fabric"`
	Image    string  `json:"Image"`
}

type SearchResponse struct {
	ID       string `json:"ID"`
	Title    string `json:"Title"`
	Brand    string `json:"Brand"`
	Price    string `json:"Price"`
	Currency string `json:"Currency"`
	Category string `json:"Category"`
	Fabric   string `json:"Fabric"`
	Image    string `json:"Image"`
}

func Search(c *gin.Context) {
	db := c.MustGet("db").(*gorm.DB)

	q := c.DefaultQuery("q", c.PostForm("q"))
	imageURL := c.DefaultQuery("image_url", c.PostForm("image_url"))
	category := c.DefaultQuery("category", c.PostForm("category"))
	minPriceStr := c.DefaultQuery("min_price", c.PostForm("min_price"))
	maxPriceStr := c.DefaultQuery("max_price", c.PostForm("max_price"))
	sortOpt := c.DefaultQuery("sort", c.PostForm("sort"))
	gender := util.NormalizeGender(c.DefaultQuery("gender", c.PostForm("gender")))

	stream := c.Query("stream") == "true" || c.PostForm("stream") == "true"

	uidStr, ok := c.Get("uid")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	uid, err := convertUserID(uidStr)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "invalid user ID"})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	limit := 20
	offset := (page - 1) * limit

	var results []SearchResult

	sendStreamEvent := func(event, data string) {
		if stream {
			fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", event, data)
			c.Writer.Flush()
		}
	}

	var base64Img string
	if c.Request.Method == "POST" {
		var req struct {
			Base64Image string `json:"base64_image"`
		}
		if err := c.ShouldBindJSON(&req); err == nil && req.Base64Image != "" {
			base64Img = req.Base64Image
		}
	}

	token := c.DefaultQuery("search_token", c.PostForm("search_token"))
	ctx := c.Request.Context()

	var vec []float32
	var remaining *int

	if token != "" {
		// Cached path — no embed service call
		v, err := util.GetSearchVec(ctx, token)
		if err != nil {
			// Token expired or invalid, treat as a fresh search later
			token = ""
		} else {
			vec = v
		}
	}

	if imageURL != "" || base64Img != "" || len(vec) > 0 {
		if stream {
			c.Writer.Header().Set("Content-Type", "text/event-stream")
			c.Writer.Header().Set("Cache-Control", "no-cache")
			c.Writer.Header().Set("Connection", "keep-alive")
			c.Writer.Flush()
		}

		v, ok := c.Get("vector")
		if !ok {
			if !stream {
				c.JSON(http.StatusInternalServerError, gin.H{"message": "vector db not found"})
			}
			return
		}
		qd := v.(*qdrant.Client)

		lim := util.NewFeatureLimiter(db)

		if len(vec) == 0 {
			// Charge the limit for a fresh embed
			usage, err := lim.CheckAndIncrement(uid, "image_search")
			if err != nil {
				if stream {
					sendStreamEvent("error", "Failed to check usage limit")
				} else {
					c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check usage limit"})
				}
				return
			}
			if !usage.Allowed {
				if stream {
					sendStreamEvent("error", "Daily image search limit reached")
				} else {
					c.JSON(http.StatusTooManyRequests, gin.H{
						"error":     "daily image search limit exceeded",
						"remaining": 0,
						"limit":     usage.Limit,
					})
				}
				return
			}
			remaining = &usage.Remaining

			sendStreamEvent("status", "Hmm, let me take a look at this...")

			reqPayload := map[string]string{}
			if base64Img != "" {
				reqPayload["base64_image"] = base64Img
			} else {
				reqPayload["image_url"] = imageURL
			}

			reqBody, _ := json.Marshal(reqPayload)
			resp, err := http.Post(config.Get().EmbedURL+"/embed", "application/json", bytes.NewBuffer(reqBody))
			if err != nil {
				slog.Error("embed service call failed", "err", err)
				c.JSON(http.StatusInternalServerError, gin.H{"message": "failed to generate embedding"})
				return
			}
			defer resp.Body.Close()

			var embedResp struct {
				Image []float32 `json:"image"`
			}
			bodyBytes, _ := io.ReadAll(resp.Body)
			if err := json.Unmarshal(bodyBytes, &embedResp); err != nil || len(embedResp.Image) == 0 {
				if stream {
					sendStreamEvent("error", "Invalid embedding response")
				} else {
					c.JSON(http.StatusInternalServerError, gin.H{"message": "invalid embedding response"})
				}
				return
			}
			vec = embedResp.Image

			// Cache and issue token for reuse
			token = uuid.New().String()
			if err := util.PutSearchVec(ctx, token, vec); err != nil {
				slog.Warn("vec cache write failed", "err", err)
				token = ""
			}
		} else {
			// For token reuse, just check if they are within limits (don't increment)
			usage, err := lim.Check(uid, "image_search")
			if err != nil {
				if !stream {
					c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to check usage limit"})
				}
				return
			}
			if !usage.Allowed {
				if stream {
					sendStreamEvent("error", "Daily image search limit reached")
				} else {
					c.JSON(http.StatusTooManyRequests, gin.H{
						"error":     "daily image search limit exceeded",
						"remaining": 0,
						"limit":     usage.Limit,
					})
				}
				return
			}
			remaining = &usage.Remaining
		}

		sendStreamEvent("status", "On it! Searching through the catalog...")

		var qdFilters []*qdrant.Condition
		qdFilters = append(qdFilters, qdrant.NewMatchBool("available", true))
		if category != "" && category != "All" {
			qdFilters = append(qdFilters, qdrant.NewMatchKeyword("category", category))
		}
		if gender != "" && gender != "unisex" {
			qdFilters = append(qdFilters, qdrant.NewMatchKeywords("gender", gender, "unisex"))
		}

		limit64 := uint64(limit)
		offset64 := uint64(offset)
		pts, err := qd.Query(ctx, &qdrant.QueryPoints{
			CollectionName: "products",
			Query: qdrant.NewQueryNearest(
				qdrant.NewVectorInputDense(vec),
			),
			Using:       qdrant.PtrOf("img"),
			Filter:      &qdrant.Filter{Must: qdFilters},
			Limit:       &limit64,
			Offset:      &offset64,
			WithPayload: qdrant.NewWithPayload(true),
		})
		if err != nil {
			slog.Error("qdrant query failed", "err", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "vector search failed"})
			return
		}

		ids := make([]string, 0, len(pts))
		for _, pt := range pts {
			if pt.Payload != nil {
				if pid, ok := pt.Payload["pid"]; ok {
					ids = append(ids, pid.GetStringValue())
				}
			}
		}

		if len(ids) > 0 {
			pgQuery := `
			SELECT p.id, p.title, p.brand, p.price, p.currency, p.category, p.fabric,
				   COALESCE(p.images->>0, '') AS image
			FROM products p
			JOIN unnest(?::text[]) WITH ORDINALITY AS t(id, ord) ON p.id = t.id
			ORDER BY t.ord
			`
			if err := db.Raw(pgQuery, pq.Array(ids)).Scan(&results).Error; err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"message": "db query failed"})
				return
			}
		}
	} else {
		query := db.Table("products").
			Select("id, title, brand, price, currency, category, fabric, COALESCE(images->>0, '') as image")

		if q != "" {
			search := "%" + q + "%"
			query = query.Where("title ILIKE ? OR brand ILIKE ?", search, search)
		}

		if category != "" && category != "All" {
			query = query.Where("category ILIKE ?", category)
		}

		if gender != "" && gender != "unisex" {
			query = query.Where("gender IN (?, 'unisex')", gender)
		}

		if minPriceStr != "" {
			if p, err := strconv.ParseFloat(minPriceStr, 64); err == nil && p >= 0 {
				query = query.Where("price >= ?", p)
			}
		}
		if maxPriceStr != "" {
			if p, err := strconv.ParseFloat(maxPriceStr, 64); err == nil && p > 0 {
				query = query.Where("price <= ?", p)
			}
		}

		switch sortOpt {
		case "price_asc":
			query = query.Order("price asc")
		case "price_desc":
			query = query.Order("price desc")
		case "newest":
			query = query.Order("created_at desc")
		case "relevance":
			query = query.Order("created_at desc")
		default:
			query = query.Order("created_at desc")
		}

		if err := query.Limit(limit).Offset(offset).Scan(&results).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "search failed"})
			return
		}
	}

	response := make([]SearchResponse, len(results))
	for i, r := range results {
		response[i] = SearchResponse{
			ID:       r.ID,
			Title:    r.Title,
			Brand:    r.Brand,
			Price:    fmt.Sprintf("%.2f", r.Price),
			Currency: r.Currency,
			Category: r.Category,
			Fabric:   r.Fabric,
			Image:    r.Image,
		}
	}

	payload := gin.H{
		"products": response,
		"page":     page,
		"next":     len(results) == limit,
	}

	if remaining != nil {
		payload["remaining"] = *remaining
	}

	if stream {
		b, _ := json.Marshal(payload)
		sendStreamEvent("result", string(b))
		return
	}

	c.JSON(http.StatusOK, payload)
}
