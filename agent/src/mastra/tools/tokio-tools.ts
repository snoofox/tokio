import { createTool } from "@mastra/core/tools";
import { turso } from "../../db/turso";
import { qd } from "../../db/qdrant";
import { z } from "zod";

const fashionCategories = [
  "Tops",
  "Bottoms",
  "Outerwear",
  "Dresses",
  "Footwear",
  "Accessories",
  "Bags",
  "Jewelry",
] as const;

export const visualSearchTool = createTool({
  id: "visualSearch",
  description: "Find visually similar products using product ID or image data.",
  inputSchema: z.object({
    productId: z.number().describe("Product ID to find similar items for"),
    limit: z.number().optional().default(5).describe("Number of similar products to return"),
  }),
  outputSchema: z.array(z.object({
    id: z.number(),
    title: z.string(),
    brand: z.string(),
    price: z.number(),
    currency: z.string(),
    category: z.string().optional(),
    color: z.string().optional(),
    fabric: z.string().optional(),
    fit: z.string().optional(),
    gender: z.string().optional(),
    images: z.any().optional(),
    similarity: z.number().describe("Similarity score (0-1, higher is more similar)"),
  })),
  execute: async ({ productId, limit = 5 }) => {
    try {
      let searchVector: number[];

      const vectorResult = await qd.retrieve("products", {
        ids: [productId],
        with_vector: true,
      });

      if (!vectorResult.length || !vectorResult[0].vector) {
        console.log(`No vector found for product ID: ${productId}`);
        return [];
      }

      const vectorData = vectorResult[0].vector as any;
      if (vectorData.img) {
        searchVector = vectorData.img;
      } else if (Array.isArray(vectorData)) {
        searchVector = vectorData;
      } else {
        console.log(`Invalid vector format for product ID: ${productId}`);
        return [];
      }

      const searchResults = await qd.search("products", {
        vector: { name: "img", vector: searchVector },
        limit: limit + 1,
      });

      if (!searchResults.length) return [];

      const filteredResults = searchResults.filter(result =>
        parseInt(result.id as string) !== productId
      ).slice(0, limit);

      const productIds = filteredResults.map(r => parseInt(r.id as string));
      if (!productIds.length) return [];

      const placeholders = productIds.map(() => "?").join(",");
      const res = await turso.execute(
        `SELECT * FROM products WHERE id IN (${placeholders}) AND available = true`,
        productIds
      );

      const productsWithSimilarity = res.rows.map(row => {
        const searchResult = filteredResults.find(r => parseInt(r.id as string) === row.id);
        return {
          id: row.id as number,
          title: row.title as string,
          brand: row.brand as string,
          price: row.price as number,
          currency: row.currency as string,
          category: row.category as string || undefined,
          color: row.color as string || undefined,
          fabric: row.fabric as string || undefined,
          fit: row.fit as string || undefined,
          gender: row.gender as string || undefined,
          images: row.images ? JSON.parse(row.images as string) : undefined,
          similarity: searchResult?.score || 0,
        };
      });

      return productsWithSimilarity.sort((a, b) => b.similarity - a.similarity);
    } catch (err) {
      console.error("Visual search failed:", err);
      return [];
    }
  },
});

export const searchTool = createTool({
  id: "search",
  description: "Search products using keywords and optional filters like gender and price range.",
  inputSchema: z.object({
    keyword: z.string().describe("Semantic search term for finding products"),
    gender: z.enum(["men", "women", "kids", "unisex"]).optional().describe("Product gender category"),
    minPrice: z.number().int().optional(),
    maxPrice: z.number().int().optional(),
  }),
  outputSchema: z.array(z.object({
    id: z.number(),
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
  })),
  execute: async ({ keyword, gender, minPrice, maxPrice }) => {
    try {
      const embedRes = await fetch("http://localhost:8000/embed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: keyword }),
      });
      if (!embedRes.ok) return [];
      const embedData = (await embedRes.json()) as { text: number[] | null };
      if (!embedData.text) return [];

      const searchResult = await qd.search("products", {
        vector: { name: "txt", vector: embedData.text },
        limit: 100,
      });
      if (!searchResult.length) return [];

      const ids = searchResult.map((r) => r.id);
      let query = `SELECT * FROM products WHERE id IN (${ids.map(() => "?").join(",")})`;
      const args: any[] = [...ids];

      if (gender) {
        query += ` AND gender = ?`;
        args.push(gender);
      }
      if (minPrice !== undefined) {
        query += ` AND price >= ?`;
        args.push(minPrice);
      }
      if (maxPrice !== undefined) {
        query += ` AND price <= ?`;
        args.push(maxPrice);
      }
      query += ` LIMIT 5`;

      const res = await turso.execute(query, args);
      return res.rows.map((r) => ({
        id: r.id as number,
        url: r.url as string,
        title: r.title as string,
        brand: r.brand as string,
        price: r.price as number,
        currency: r.currency as string,
        color: (r.color as string) || undefined,
        fabric: (r.fabric as string) || undefined,
        fit: (r.fit as string) || undefined,
        gender: (r.gender as string) || undefined,
        category: (r.category as string) || undefined,
        images: r.images ? r.images : undefined,
      }));
    } catch (err) {
      console.error("Search failed:", err);
      return [];
    }
  },
});

export const bookmarkProductTool = createTool({
  id: "bookmarkProduct",
  description: "Bookmark a product for a user or remove if already bookmarked.",
  inputSchema: z.object({
    userId: z.number().describe("User ID"),
    productId: z.number().describe("Product ID to bookmark"),
  }),
  outputSchema: z.object({
    message: z.string(),
    isBookmarked: z.boolean(),
  }),
  execute: async ({ userId, productId }) => {
    try {
      const existing = await turso.execute(
        "SELECT id FROM bookmarks WHERE user_id = ? AND product_id = ? AND deleted_at IS NULL",
        [userId, productId]
      );

      if (existing.rows.length > 0) {
        await turso.execute(
          "UPDATE bookmarks SET deleted_at = datetime('now') WHERE id = ?",
          [existing.rows[0].id]
        );
        return { message: "bookmark removed", isBookmarked: false };
      } else {
        await turso.execute(
          "INSERT INTO bookmarks (user_id, product_id, created_at, updated_at) VALUES (?, ?, datetime('now'), datetime('now'))",
          [userId, productId]
        );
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
  description: "Record a user interaction with a product (like, view, etc.). Default is 'like'.",
  inputSchema: z.object({
    userId: z.number().describe("User ID"),
    productId: z.number().describe("Product ID"),
    action: z.enum(["like", "dislike", "view", "comment"]).optional().default("like"),
  }),
  outputSchema: z.object({
    message: z.string(),
    success: z.boolean(),
  }),
  execute: async ({ userId, productId, action = "like" }) => {
    try {
      const existing = await turso.execute(
        "SELECT id FROM events WHERE user_id = ? AND product_id = ?",
        [userId, productId]
      );

      if (existing.rows.length > 0) {
        await turso.execute(
          "UPDATE events SET action = ?, updated_at = datetime('now') WHERE id = ?",
          [action, existing.rows[0].id]
        );
      } else {
        await turso.execute(
          "INSERT INTO events (user_id, product_id, action, created_at, updated_at) VALUES (?, ?, ?, datetime('now'), datetime('now'))",
          [userId, productId, action]
        );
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
    userId: z.number().describe("User ID"),
    category: z.enum(fashionCategories).optional().describe("Filter by category"),
  }),
  outputSchema: z.array(z.object({
    id: z.number(),
    title: z.string(),
    category: z.string().optional(),
  })),
  execute: async ({ userId, category }) => {
    try {
      let query = "SELECT id, title, category FROM wardrobe_items WHERE user_id = ? AND deleted_at IS NULL";
      const args: any[] = [userId];

      if (category) {
        query += " AND category = ?";
        args.push(category);
      }

      const res = await turso.execute(query, args);

      return res.rows.map(row => ({
        id: row.id as number,
        title: row.title as string,
        category: row.category as string || undefined,
      }));
    } catch (err) {
      console.error("Get wardrobe failed:", err);
      return [];
    }
  },
});
