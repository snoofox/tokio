import { createTool } from "@mastra/core/tools";
import { sql } from "../../db/postgres";
import { z } from "zod";
import { parseJSON, parseQuery } from "../../utils.js";
import { spendCreditsTx } from "../../middleware/limiter.js";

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
  description:
    "Search the product catalog by keywords. Matches ALL terms against title, brand, color, fabric, fit, category (AND semantics). Returns up to 5 products. Empty result means nothing matched. Try different words, not the same query again.",
  inputSchema: z.object({
    keyword: z
      .string()
      .trim()
      .min(1, "Keyword cannot be empty")
      .max(200, "Keyword exceeds maximum length")
      .describe(
        "A comma-separated list of visual product characteristics. Example: 'black, leather, bomber jacket'. Constraints: Maximum 5 words. Do not use conversational sentences or abstract intents.",
      ),
    minPrice: z.number().int().nonnegative().optional(),
    maxPrice: z.number().int().positive().optional(),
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

    const conditions = [sql`p.deleted_at IS NULL`, sql`p.status = 'Published'`];
    if (currency && currency !== "All") {
      conditions.push(sql`p.currency = ${currency}`);
    }
    if (targetGender && targetGender !== "All") {
      conditions.push(sql`p.gender = ${targetGender}`);
    }
    if (minPrice !== undefined) {
      conditions.push(sql`p.price >= ${minPrice}`);
    }
    if (maxPrice !== undefined) {
      conditions.push(sql`p.price <= ${maxPrice}`);
    }

    const baseWhere = sql`WHERE ${conditions.reduce((acc, c) => sql`${acc} AND ${c}`)}`;

    const qStr = parseQuery(keyword);
    // Empty after cleaning = caller sent punctuation; match nothing, not everything.
    if (!qStr) return [];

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

    const toOut = (r: ProductRow) => ({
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
    });

    try {
      // Pass 1: full-text match. websearch_to_tsquery ANDs plain terms,
      // so "powder blue linen" only matches rows containing all three.
      const fts = await sql<ProductRow[]>`
        SELECT p.*, s.name as store_name, s.domain as store_domain
        FROM products p
        LEFT JOIN stores s ON p.store_id = s.id
        ${baseWhere} AND p.fts_document @@ websearch_to_tsquery('english', ${qStr})
        ORDER BY ts_rank(p.fts_document, websearch_to_tsquery('english', ${qStr})) DESC
        LIMIT 5
      `;
      if (fts.length > 0) return fts.map(toOut);

      // Pass 2: substring fallback for tokens the stemmer misses
      // (short codes, hyphenates, brand fragments). Each term must hit
      // title, brand, color, fabric, fit, or category, still AND semantics.
      const terms = qStr
        .split(" ")
        .filter((t) => t.length >= 2)
        .slice(0, 5);
      if (terms.length === 0) return [];
      const likeConds = terms.map(
        (t) =>
          sql`(p.title ILIKE ${`%${t}%`} OR p.brand ILIKE ${`%${t}%`} OR p.color ILIKE ${`%${t}%`} OR p.fabric ILIKE ${`%${t}%`} OR p.fit ILIKE ${`%${t}%`} OR p.category ILIKE ${`%${t}%`})`,
      );
      const likeWhere = sql`WHERE ${baseWhere} AND ${likeConds.reduce((acc, c) => sql`${acc} AND ${c}`)}`;
      const like = await sql<ProductRow[]>`
        SELECT p.*, s.name as store_name, s.domain as store_domain
        FROM products p
        LEFT JOIN stores s ON p.store_id = s.id
        ${likeWhere}
        ORDER BY p.created_at DESC
        LIMIT 5
      `;
      return like.map(toOut);
    } catch (err) {
      console.error("[searchTool] postgres query failed:", err);
      return [];
    }
  },
});

export const tryon = createTool({
  id: "tryon",
  description:
    "Prepare a virtual try-on card for a product. Call when the user wants to see a garment on themselves ('try this on', 'how would this look on me'). Pass the exact product id string from search results or the product in context. Returns product info so the app can render a try-on card — the app runs the image generation itself. Only clothing works; footwear, bags, jewellery, headwear, and accessories are unsupported.",
  inputSchema: z.object({
    productId: z
      .string()
      .trim()
      .min(1, "Product ID cannot be empty")
      .max(200, "Product ID exceeds maximum length")
      .describe("The exact product id string from search results or the product in context."),
  }),
  outputSchema: z.object({
    supported: z.boolean(),
    productId: z.string(),
    title: z.string().optional(),
    brand: z.string().optional(),
    price: z.number().optional(),
    currency: z.string().optional(),
    category: z.string().optional(),
    garmentImage: z.string().optional(),
    reason: z.string().optional(),
  }),
  execute: async ({ productId }, { requestContext }) => {
    const userId = Number(requestContext?.get("userId"));
    if (!userId || !Number.isInteger(userId) || userId <= 0) {
      return { supported: false, productId, reason: "unauthorized" };
    }
    const supportedCategories: Record<string, boolean> = {
      Tops: true,
      Bottoms: true,
      Dresses: true,
      Outerwear: true,
      Activewear: true,
      Ethnicwear: true,
      Innerwear: true,
      Sets: true,
    };
    try {
      const rows = await sql`
        SELECT p.id, p.title, p.brand, p.price, p.currency, p.category, p.images,
               s.name AS store_name, s.domain AS store_domain
        FROM products p
        LEFT JOIN stores s ON s.id = p.store_id
        WHERE p.id = ${productId} AND p.status = 'Published' AND p.deleted_at IS NULL
        LIMIT 1
      `;
      const row = rows[0] as
        | {
            id: string;
            title: string;
            brand: string;
            price: string | number;
            currency: string;
            category?: string;
            images?: string | string[];
            store_name?: string;
            store_domain?: string;
          }
        | undefined;
      if (!row) {
        return { supported: false, productId, reason: "no product found with that id" };
      }
      if (!row.category || !supportedCategories[row.category]) {
        return {
          supported: false,
          productId,
          reason: `try-on is not supported for ${row.category || "this item"} — only clothing works, not footwear, bags, jewellery, headwear, or accessories`,
        };
      }
      const images =
        (typeof row.images === "string"
          ? parseJSON<string[]>(row.images)
          : (row.images as string[])) || [];
      return {
        supported: true,
        productId: row.id,
        title: row.title,
        brand: row.store_name || row.brand || row.store_domain || undefined,
        price: Number(row.price),
        currency: row.currency,
        category: row.category,
        garmentImage: images[0] || undefined,
      };
    } catch (err) {
      console.error("[tryonTool] product lookup failed:", err);
      return { supported: false, productId, reason: "product lookup failed" };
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
      caption: z.string().optional(),
    }),
  ),
  execute: async ({ category }, { requestContext }) => {
    const userId = Number(requestContext?.get("userId"));
    if (!userId || !Number.isInteger(userId) || userId <= 0) return [];
    try {
      const res = await sql`
        SELECT id, title, category, caption FROM wardrobe_items
        WHERE user_id = ${userId} AND deleted_at IS NULL
        ${category ? sql`AND category = ${category}` : sql``}
        ORDER BY id
        LIMIT 200
      `;

      return res.map((row) => ({
        id: Number(row.id),
        title: row.title as string,
        category: (row.category as string) || undefined,
        caption: (row.caption as string) || undefined,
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
    productId: z
      .string()
      .trim()
      .min(1, "Product ID cannot be empty")
      .max(100, "Product ID exceeds maximum length")
      .describe("The exact product id of the product."),
    targetPrice: z
      .number()
      .positive("Target price must be greater than 0")
      .finite("Target price must be a finite number")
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
    if (!userId || !Number.isInteger(userId) || userId <= 0) {
      return { message: "unauthorized", success: false };
    }

    try {
      return await sql.begin(async (tx) => {
        const [existing] = await tx`
          SELECT id, is_active FROM price_alerts
          WHERE user_id = ${userId} AND product_id = ${productId} AND deleted_at IS NULL
          FOR UPDATE
        `;

        if (!existing || !existing.is_active) {
          const spent = await spendCreditsTx(tx, userId, "price_alert");
          if (!spent) {
            return {
              message:
                "You don't have enough credits to create a price alert. Please top up your balance.",
              success: false,
            };
          }
        }

        await tx`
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
      });
    } catch (err) {
      console.error("Alert creation failed:", err);
      if ((err as { code?: string })?.code === "23503") {
        return {
          message: `No product found with id ${productId}. Pass the full product id from the search results or product details, e.g. 'shopify:store.com:123:slug'.`,
          success: false,
        };
      }
      throw new Error("Database error: Could not create price alert");
    }
  },
});
