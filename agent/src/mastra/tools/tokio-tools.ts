import { createTool } from "@mastra/core/tools";
import { sql } from "../../db/postgres";
import { qd } from "../../db/qdrant";
import { z } from "zod";

const fashionCategories = [
  "Tops",
  "Bottoms",
  "Dresses",
  "Outerwear",
  "Footwear",
  "Bags",
  "Jewellery",
  "Headwear",
  "Activewear",
  "Ethnicwear",
  "Innerwear",
  "Accessories",
] as const;

export const searchTool = createTool({
  id: "search",
  description:
    "Search products using keywords and optional filters like gender and price range.",
  inputSchema: z.object({
    keyword: z.string().describe("Semantic search term for finding products"),
    currency: z.string().describe("User currency code (e.g., USD, INR)"),
    gender: z
      .enum(["men", "women", "unisex"])
      .describe("Product gender category"),
    minPrice: z.number().int().optional(),
    maxPrice: z.number().int().optional(),
  }),
  outputSchema: z.array(
    z.object({
      id: z.string(),
      url: z.string(),
      title: z.string(),
      brand: z.string(),
      price: z.number(),
      currency: z.string(),
      color: z.string().optional(),
      fabric: z.string().optional(),
      fit: z.string().optional(),
      gender: z.string().optional(),
      category: z.string().optional(),
      images: z.any().optional(),
    }),
  ),
  execute: async ({ keyword, currency, gender, minPrice, maxPrice }) => {
    console.log(`[searchTool] executing search | keyword: "${keyword}", currency: ${currency}, gender: ${gender}, range: ${minPrice}-${maxPrice}`);

    const embedServiceUrl = process.env.EMBED_SERVICE_URL;
    if (!embedServiceUrl) {
      console.error("[searchTool] aborting: EMBED_SERVICE_URL environment variable is missing");
      return [];
    }

    const embedRes = await fetch(`${embedServiceUrl}/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: keyword }),
    });

    if (!embedRes.ok) {
      console.error(`[searchTool] embedding failed: embed service returned status ${embedRes.status}`);
      return [];
    }

    const embedData = (await embedRes.json()) as { text: number[] | null };
    if (!embedData.text) {
      console.error("[searchTool] embedding failed: embed service returned empty vector");
      return [];
    }

    const filters: any[] = [{ key: "currency", match: { value: currency } }];
    if (gender) {
      filters.push({ key: "gender", match: { value: gender } });
    }

    const searchResult = await qd.search("products", {
      vector: { name: "txt", vector: embedData.text },
      filter: { must: filters },
      limit: 50,
    });

    if (!searchResult.length) {
      console.log("[searchTool] qdrant returned 0 results for the given filters and vector");
      return [];
    }

    const ids = searchResult
      .map((r) => r.payload?.pid as string)
      .filter(Boolean);
      
    console.log(`[searchTool] qdrant found ${ids.length} potential matches. querying postgres for availability/price...`);

    let res;
    try {
      if (minPrice !== undefined && maxPrice !== undefined) {
        res = await sql`
          SELECT p.*
          FROM unnest(${ids}::text[]) WITH ORDINALITY AS t(id, ord)
          JOIN products p ON p.id = t.id
          WHERE p.available = true AND p.price >= ${minPrice} AND p.price <= ${maxPrice}
          ORDER BY t.ord
          LIMIT 5
        `;
      } else if (minPrice !== undefined) {
        res = await sql`
          SELECT p.*
          FROM unnest(${ids}::text[]) WITH ORDINALITY AS t(id, ord)
          JOIN products p ON p.id = t.id
          WHERE p.available = true AND p.price >= ${minPrice}
          ORDER BY t.ord
          LIMIT 5
        `;
      } else if (maxPrice !== undefined) {
        res = await sql`
          SELECT p.*
          FROM unnest(${ids}::text[]) WITH ORDINALITY AS t(id, ord)
          JOIN products p ON p.id = t.id
          WHERE p.available = true AND p.price <= ${maxPrice}
          ORDER BY t.ord
          LIMIT 5
        `;
      } else {
        res = await sql`
          SELECT p.*
          FROM unnest(${ids}::text[]) WITH ORDINALITY AS t(id, ord)
          JOIN products p ON p.id = t.id
          WHERE p.available = true
          ORDER BY t.ord
          LIMIT 5
        `;
      }
    } catch (dbErr) {
      console.error("[searchTool] postgres query failed:", dbErr);
      return [];
    }

    console.log(`[searchTool] returning ${res.length} valid products from postgres`);

    return res.map((r) => ({
      id: r.id as string,
      url: r.url as string,
      title: r.title as string,
      brand: r.brand as string,
      price: Number(r.price),
      currency: r.currency as string,
      color: (r.color as string) || undefined,
      fabric: (r.fabric as string) || undefined,
      fit: (r.fit as string) || undefined,
      gender: (r.gender as string) || undefined,
      category: (r.category as string) || undefined,
      images: r.images
        ? typeof r.images === "string"
          ? JSON.parse(r.images)
          : r.images
        : undefined,
    }));
  },
});

export const bookmarkProductTool = createTool({
  id: "bookmarkProduct",
  description: "Bookmark a product for a user or remove if already bookmarked.",
  inputSchema: z.object({
    userId: z
      .union([z.number(), z.string()])
      .pipe(z.coerce.number())
      .describe("User ID"),
    productId: z.string().describe("Product ID to bookmark"),
  }),
  outputSchema: z.object({
    message: z.string(),
    isBookmarked: z.boolean(),
  }),
  execute: async ({ userId, productId }) => {
    try {
      const existing = await sql`
        SELECT id FROM bookmarks
        WHERE user_id = ${userId} AND product_id = ${productId} AND deleted_at IS NULL
      `;

      if (existing.length > 0) {
        await sql`
          UPDATE bookmarks SET deleted_at = CURRENT_TIMESTAMP WHERE id = ${Number(existing[0].id)}
        `;
        return { message: "bookmark removed", isBookmarked: false };
      } else {
        await sql`
          INSERT INTO bookmarks (user_id, product_id, created_at, updated_at)
          VALUES (${userId}, ${productId}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        `;
        return { message: "bookmarked", isBookmarked: true };
      }
    } catch (err) {
      console.error("Bookmark failed:", err);
      throw err;
    }
  },
});

export const likeProductTool = createTool({
  id: "likeProduct",
  description:
    "Record a user interaction with a product (like, view, etc.). Default is 'like'.",
  inputSchema: z.object({
    userId: z
      .union([z.number(), z.string()])
      .pipe(z.coerce.number())
      .describe("User ID"),
    productId: z.string().describe("Product ID"),
    action: z
      .enum(["like", "dislike", "view", "comment"])
      .optional()
      .default("like"),
  }),
  outputSchema: z.object({
    message: z.string(),
    success: z.boolean(),
  }),
  execute: async ({ userId, productId, action = "like" }) => {
    try {
      const existing = await sql`
        SELECT id FROM events WHERE user_id = ${userId} AND product_id = ${productId}
      `;

      if (existing.length > 0) {
        await sql`
          UPDATE events SET action = ${action}, updated_at = CURRENT_TIMESTAMP WHERE id = ${Number(existing[0].id)}
        `;
      } else {
        await sql`
          INSERT INTO events (user_id, product_id, action, created_at, updated_at)
          VALUES (${userId}, ${productId}, ${action}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        `;
      }
      return { message: "recorded", success: true };
    } catch (err) {
      console.error("Like/Event failed:", err);
      throw err;
    }
  },
});

export const getWardrobeTool = createTool({
  id: "getWardrobe",
  description: "Get the user's wardrobe items to see what they already own.",
  inputSchema: z.object({
    userId: z
      .union([z.number(), z.string()])
      .pipe(z.coerce.number())
      .describe("User ID"),
    category: z
      .enum(fashionCategories)
      .optional()
      .describe("Filter by category"),
  }),
  outputSchema: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      category: z.string().optional(),
    }),
  ),
  execute: async ({ userId, category }) => {
    try {
      const res = await sql`
        SELECT id, title, category FROM wardrobe_items
        WHERE user_id = ${userId} AND deleted_at IS NULL
        ${category ? sql`AND category = ${category}` : sql``}
      `;

      return res.map((row) => ({
        id: Number(row.id),
        title: row.title as string,
        category: (row.category as string) || undefined,
      }));
    } catch (err) {
      console.error("Get wardrobe failed:", err);
      return [];
    }
  },
});
