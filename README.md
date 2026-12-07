# tokio

**Your personal AI stylist.**

`tokio` is a fashion discovery app built to help you figure out what to wear, what to buy, and when to buy it. It gives you a feed ranked by your taste, visual and keyword search across independent brands, a digital wardrobe, price-drop alerts, virtual try-on, and a stylist chat that knows your build, coloring, and the clothes you already own.

## Why this is open source

Online fashion catalogs are messy. Store titles, tags, and category labels routinely contradict the actual garment in the photo—an oversized linen shirt gets tagged as a jacket, men's and women's sections get mixed up, and product descriptions say nothing about fit, fabric, or color.

`tokio` was built to fix that by trusting visual signals over noisy merchant text:

- Every product image and title is embedded into a shared FashionCLIP vector space (`Marqo/marqo-fashionCLIP`).
- Trained classifiers predict category and gender; low-confidence or ambiguous items are held back for manual review instead of polluting search and feeds.
- User photos and wardrobe items are turned into structured visual descriptions so the stylist reasons about undertone, build, and pairing rather than generic trends.

Running the live multi-store scrapers, GPU captioning, vision inference, and virtual try-on pipeline long-term isn't feasible for me to sustain solo, so I'm open-sourcing the full codebase.

## How it works

### System overview

PostgreSQL (with `pgvector`) acts as both the main database and the internal message queue, so services stay decoupled without running a separate broker.

```mermaid
flowchart LR
    Mobile["Mobile & Web App"] --> Core["Core API (Go)"]
    Mobile --> Stylist["AI Stylist (TypeScript)"]
    Admin["Admin Dashboard"] --> Core
    Site["Landing Site"] --> Core

    Core --> DB[("PostgreSQL + pgvector")]
    Core --> Storage[("Object Storage (S3 / MinIO)")]
    Core --> Embed["Embedding Service (Python)"]
    Core --> External["Try-On · Captioning · Push · Email"]

    Stylist --> DB
    Stylist --> LLM["OpenRouter LLM"]

    Scraper["Store Scraper (Python)"] --> DB
    Embed --> DB
```

### 1. Turning noisy store listings into a clean catalog

The scraper crawls Shopify stores on a schedule and checks store sitemaps to detect removed products. New updates flow through PostgreSQL notifications into the core API and embedding worker before ever appearing in the app:

```mermaid
flowchart LR
    Crawl["Scheduled store crawl"] --> Events["Event queue in Postgres"]
    Events --> Upsert["Core API upserts product"]
    Upsert -->|"Price dropped below target"| Push["Push notification to watchers"]
    Upsert -->|"Queued for embedding"| CLIP["FashionCLIP ONNX (512-d image + text vectors)"]
    CLIP --> Clf["Category & gender classifiers"]
    Clf -->|"High confidence"| Live["Published to feed & search"]
    Clf -->|"Uncertain"| Review["Held for admin review"]
    Clf -->|"Non-apparel / junk"| Drop["Rejected"]
```

### 2. Personalization, stylist chat, and virtual try-on

- **Taste-ranked feed:** Every like and dislike rebuilds your personal image and text taste vectors, so your feed sorts published items by vector similarity to what you actually gravitate toward.
- **Visual context:** Uploading your photo or adding an item to your wardrobe triggers background vision captioning, capturing skin tone, hair, build, fabric, and fit.
- **Stylist & try-on:** The stylist combines your profile, wardrobe, and live catalog searches to give grounded picks—or tell you honestly when nothing in the catalog fits. When you ask to see an item on yourself, the app deducts a credit, generates the try-on image, converts it to WebP, and stores it in object storage.

```mermaid
sequenceDiagram
    participant User as App
    participant Agent as AI Stylist
    participant DB as Postgres + pgvector
    participant API as Core API
    participant TryOn as Try-On & Storage

    User->>Agent: Ask for outfit advice or item search
    Agent->>DB: Read profile, wardrobe & chat memory
    Agent->>DB: Search catalog & set price alerts
    Agent-->>User: Stream grounded picks or try-on prompt
    User->>API: Request virtual try-on
    API->>DB: Deduct credit
    API->>TryOn: Generate try-on image & save WebP
    API-->>User: Return try-on preview
```

## Project structure

| Folder | Stack | Purpose |
| --- | --- | --- |
| `app/` | Expo, React Native | Mobile and web app (feed, search, stylist chat, wardrobe, alerts) |
| `api/` | Go, Gin, PostgreSQL | Core backend, auth, feed ranking, search, credits/IAP, try-on, alerts |
| `agent/` | TypeScript, Hono, Mastra | Streaming AI stylist with conversation memory and catalog tools |
| `embed/` | Python, FastAPI, ONNX Runtime, ZeroMQ | FashionCLIP inference server and background catalog classifier |
| `scraper/` | Python, asyncio, SQLAlchemy | Scheduled store crawler and sitemap reconciler |
| `zenith/` | React, Vite, Tailwind | Admin dashboard for reviewing flagged products and managing stores |
| `web/` | Astro, Tailwind | Marketing site, email verification, and legal pages |
| `finetune/` | Python, scikit-learn | Scripts for training classifiers and generating product captions |

## Running locally

Copy the example environment file and fill in `JWT_SECRET` (at least 32 characters) along with any external provider keys you plan to use:

```sh
cp .env.example .env
docker compose up --build
```

This starts PostgreSQL (`pgvector`), MinIO, the Go API (`:5002`), the stylist agent (`:5003`), and the embedding service (`:5004`).

Start the client apps or scraper separately as needed:

```sh
cd app && pnpm install && pnpm start
cd zenith && pnpm install && pnpm dev
cd web && pnpm install && pnpm dev
cd scraper && python main.py
```

If you only need a local Postgres container for running tests:

```sh
make db
make db-down
```

## Tests

```sh
cd api && go test ./...
cd agent && pnpm test
cd embed && pytest
cd scraper && pytest
cd app && pnpm test -- --watchAll=false
```

## Support

If you find this useful, you can [buy me a coffee](https://buymeacoffee.com/shoto).

## License

[MIT](LICENSE)
