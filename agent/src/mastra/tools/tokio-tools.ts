import { createTool } from "@mastra/core/tools";
import { sql } from "../../db/postgres";
import { qd } from "../../db/qdrant";
import { z } from "zod";
import { parseJSON } from "../../utils.js";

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

export const search = createTool({
  id: "search",
  description:
    "Search products using keywords and optional filters like gender and price range.",
  inputSchema: z.object({
    keyword: z.string().describe("A comma-separated list of visual product characteristics. Example: 'black, leather, bomber jacket'. Constraints: Maximum 5 words. Do not use conversational sentences or abstract intents."),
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
      caption: z.string().optional(),
      images: z.any().optional(),
    }),
  ),
  toModelOutput: (output) => {
    return {
      type: "json",
      value: output.map(({ images, ...rest }) => rest),
    };
  },
  execute: async ({ keyword, minPrice, maxPrice }, { requestContext }) => {
    const currency = String(requestContext?.get("userCurrency") || "USD");
    const gender = String(requestContext?.get("userGender") || "other");
    const embedServiceUrl = process.env.EMBED_SERVICE_URL;
    if (!embedServiceUrl) {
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
      console.error(
        `[searchTool] embedding failed: embed service returned status ${embedRes.status}`,
      );
      return [];
    }

    const embedData = (await embedRes.json()) as { text: number[] | null };
    if (!embedData.text) {
      console.error(
        "[searchTool] embedding failed: embed service returned empty vector",
      );
      return [];
    }

    const filters: Array<{
      key: string;
      match?: { value: string | number };
      range?: { gte?: number; lte?: number };
    }> = [{ key: "currency", match: { value: currency } }];
    if (gender) {
      filters.push({ key: "gender", match: { value: gender } });
    }
    if (minPrice !== undefined || maxPrice !== undefined) {
      const range: { gte?: number; lte?: number } = {};
      if (minPrice !== undefined) range.gte = minPrice;
      if (maxPrice !== undefined) range.lte = maxPrice;
      filters.push({ key: "price", range });
    }

    const searchResult = await qd.search("products", {
      vector: { name: "txt", vector: embedData.text },
      filter: { must: filters },
      limit: 50,
    });

    if (!searchResult.length) {
      return [];
    }

    const ids = searchResult
      .map((r) => r.payload?.pid as string)
      .filter(Boolean);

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
          SELECT p.*, s.name as store_name, s.domain as store_domain
          FROM unnest(${ids}::text[]) WITH ORDINALITY AS t(id, ord)
          JOIN products p ON p.id = t.id
          LEFT JOIN stores s ON p.store_id = s.id
          WHERE p.available = true
          ORDER BY t.ord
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
        images: (typeof r.images === "string"
          ? parseJSON<any>(r.images)
          : (r.images as any[]) || []
        ).slice(0, 1),
      }));
    } catch (err) {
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
      console.error("Like/Event failed:", err);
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
      console.error("Get wardrobe failed:", err);
      throw new Error("Database error: Could not fetch wardrobe items");
    }
  },
});

export const alert = createTool({
  id: "createPriceAlert",
  description:
    "Tool to create a price drop alert. Use when the user wants to be notified when a product's price falls below a threshold. Constraints: Target price must be a number.",
  inputSchema: z.object({
    productId: z.string().describe("The Product ID to alert on (e.g. '12345')."),
    targetPrice: z
      .number()
      .describe("The target price threshold to trigger the alert. Example: 49.99"),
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
      console.error("Alert creation failed:", err);
      throw err;
    }
  },
});
