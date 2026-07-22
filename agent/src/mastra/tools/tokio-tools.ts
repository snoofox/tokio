import { createTool } from "@mastra/core/tools";
import { sql } from "../../db/postgres";
import { z } from "zod";
import { parseJSON, parseQuery } from "../../utils.js";
import { cfg } from "../../config.js";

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
  "Sets",
] as const;

export const search = createTool({
  id: "search",
  description: "Search products using keywords and optional filters",
  inputSchema: z.object({
    keyword: z
      .string()
      .describe(
        "A comma-separated list of visual product characteristics. Example: 'black, leather, bomber jacket'. Constraints: Maximum 5 words. Do not use conversational sentences or abstract intents.",
      ),
    minPrice: z.number().int().optional(),
    maxPrice: z.number().int().optional(),
    gender: z
      .enum(["male", "female", "unisex", "kids"])
      .optional()
      .describe(
        "Target gender for the products. If omitted, defaults to the user's gender.",
      ),
    currency: z
      .enum(["All", "USD", "INR"])
      .optional()
      .describe(
        "Target currency for the products. If omitted, defaults to the user's currency.",
      ),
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
      caption: z.string().optional(),
      images: z.array(z.string()).optional(),
    }),
  ),
  toModelOutput: (output) => {
    return {
      type: "json",
      value: output.map(({ images, ...rest }) => rest),
    };
  },
  execute: async (
    { keyword, minPrice, maxPrice, gender, currency: argCurrency },
    { requestContext },
  ) => {
    const currency =
      argCurrency || String(requestContext?.get("userCurrency") || "All");
    const targetGender =
      gender || String(requestContext?.get("userGender") || "All");
    const embedServiceUrl = process.env.EMBED_SERVICE_URL;
    if (!embedServiceUrl) {
      if (cfg.isDebug)
        console.error(
          "[searchTool] aborting: EMBED_SERVICE_URL environment variable is missing",
        );
      return [];
    }

    const embedRes = await fetch(`${embedServiceUrl}/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: keyword }),
    });

    if (!embedRes.ok) {
      if (cfg.isDebug)
        console.error(
          `[searchTool] embedding failed: embed service returned status ${embedRes.status}`,
        );
      return [];
    }

    const embedData = (await embedRes.json()) as { text: number[] | null };
    if (!embedData.text) {
      if (cfg.isDebug)
        console.error(
          "[searchTool] embedding failed: embed service returned empty vector",
        );
      return [];
    }

    const vecStr = `[${embedData.text.join(",")}]`;

    const conditions = [sql`p.deleted_at IS NULL`, sql`p.status = 'Published'`];
    if (currency && currency !== "All") {
      conditions.push(sql`p.currency = ${currency}`);
    }
    if (targetGender) {
      conditions.push(sql`p.gender = ${targetGender}`);
    }
    if (minPrice !== undefined) {
      conditions.push(sql`p.price >= ${minPrice}`);
    }
    if (maxPrice !== undefined) {
      conditions.push(sql`p.price <= ${maxPrice}`);
    }

    const whereClause = sql`WHERE ${conditions.reduce((acc, c) => sql`${acc} AND ${c}`)}`;

    const qStr = parseQuery(keyword);
    const txtConds = [
      ...conditions,
      sql`p.fts_document @@ websearch_to_tsquery('english', ${qStr})`,
    ];
    const txtWhere = sql`WHERE ${txtConds.reduce((acc, c) => sql`${acc} AND ${c}`)}`;

    interface ProductRow {
      id: string;
      url: string;
      title: string;
      brand: string;
      price: string | number;
      currency: string;
      color?: string;
      fabric?: string;
      fit?: string;
      gender?: string;
      category?: string;
      caption?: string;
      images?: string | string[];
      store_name?: string;
      store_domain?: string;
    }

    try {
      const res = await sql<ProductRow[]>`
        WITH vector_search AS (
          SELECT p.id, ROW_NUMBER() OVER(ORDER BY p.txt_embedding <=> ${vecStr}::halfvec) as rank
          FROM products p
          ${whereClause}
          ORDER BY p.txt_embedding <=> ${vecStr}::halfvec
          LIMIT 20
        ),
        text_search AS (
          SELECT p.id, ROW_NUMBER() OVER(ORDER BY ts_rank(p.fts_document, websearch_to_tsquery('english', ${qStr})) DESC) as rank
          FROM products p
          ${txtWhere}
          ORDER BY rank
          LIMIT 20
        ),
        combined_ids AS (
          SELECT id FROM vector_search
          UNION
          SELECT id FROM text_search
        )
        SELECT p.*, s.name as store_name, s.domain as store_domain,
               COALESCE(1.0 / (60 + v.rank), 0.0) + COALESCE(1.0 / (60 + t.rank), 0.0) as rrf_score
        FROM combined_ids c
        JOIN products p ON c.id = p.id
        LEFT JOIN stores s ON p.store_id = s.id
        LEFT JOIN vector_search v ON p.id = v.id
        LEFT JOIN text_search t ON p.id = t.id
        ORDER BY rrf_score DESC
        LIMIT 5
      `;

      return res.map((r: ProductRow) => ({
        id: r.id,
        url: r.url,
        title: r.title,
        brand: r.store_name || r.brand || r.store_domain || "",
        price: Number(r.price),
        currency: r.currency,
        color: r.color || undefined,
        fabric: r.fabric || undefined,
        fit: r.fit || undefined,
        gender: r.gender || undefined,
        category: r.category || undefined,
        caption: r.caption || undefined,
        images: (
          (typeof r.images === "string"
            ? parseJSON<string[]>(r.images)
            : (r.images as string[])) || []
        ).slice(0, 1),
      }));
    } catch (err) {
      if (cfg.isDebug)
        console.error("[searchTool] postgres query failed:", err);
      return [];
    }
  },
});

export const like = createTool({
  id: "likeProduct",
  description:
    "Tool to record that a user liked a product. Use when the user expresses positive interest in an item.",
  inputSchema: z.object({
    productId: z.string().describe("The Product ID (e.g. '12345')."),
  }),
  outputSchema: z.object({
    message: z.string(),
    success: z.boolean(),
  }),
  execute: async ({ productId }, { requestContext }) => {
    const userId = Number(requestContext?.get("userId"));
    if (!userId) return { message: "unauthorized", success: false };
    try {
      await sql`
        INSERT INTO events (user_id, product_id, action, created_at, updated_at)
        VALUES (${userId}, ${productId}, 'like', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT (user_id, product_id, action)
        DO UPDATE SET
          updated_at = CURRENT_TIMESTAMP,
          deleted_at = NULL
      `;
      return { message: "recorded", success: true };
    } catch (err) {
      if (cfg.isDebug) console.error("Like/Event failed:", err);
      throw err;
    }
  },
});

export const wardrobe = createTool({
  id: "getWardrobe",
  description:
    "Tool to fetch the user's wardrobe items. Use when asked what the user owns or when checking for existing outfits.",
  inputSchema: z.object({
    category: z
      .enum(fashionCategories)
      .optional()
      .describe("The fashion category to filter by. Example: 'Tops'."),
  }),
  outputSchema: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      category: z.string().optional(),
    }),
  ),
  execute: async ({ category }, { requestContext }) => {
    const userId = Number(requestContext?.get("userId"));
    if (!userId) return [];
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
      if (cfg.isDebug) console.error("Get wardrobe failed:", err);
      throw new Error("Database error: Could not fetch wardrobe items");
    }
  },
});

export const alert = createTool({
  id: "createPriceAlert",
  description:
    "Tool to create a price drop alert. Use when the user wants to be notified when a product's price falls below a threshold. Constraints: Target price must be a number.",
  inputSchema: z.object({
    productId: z
      .string()
      .describe("The Product ID to alert on (e.g. '12345')."),
    targetPrice: z
      .number()
      .describe(
        "The target price threshold to trigger the alert. Example: 49.99",
      ),
  }),
  outputSchema: z.object({
    message: z.string(),
    success: z.boolean(),
  }),
  execute: async ({ productId, targetPrice }, { requestContext }) => {
    const userId = Number(requestContext?.get("userId"));
    if (!userId) return { message: "unauthorized", success: false };
    try {
      await sql`
        INSERT INTO price_alerts (user_id, product_id, target_price, is_active, created_at, updated_at)
        VALUES (${userId}, ${productId}, ${targetPrice}, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT (user_id, product_id)
        DO UPDATE SET
          target_price = EXCLUDED.target_price,
          is_active = true,
          updated_at = CURRENT_TIMESTAMP,
          deleted_at = NULL
      `;
      return { message: "alert set", success: true };
    } catch (err) {
      if (cfg.isDebug) console.error("Alert creation failed:", err);
      throw err;
    }
  },
});
