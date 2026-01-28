import { createTool } from "@mastra/core/tools";
import { turso } from "../../db/turso";
import { qd } from "../../db/qdrant";
import { z } from "zod";

export const searchTool = createTool({
  id: "search",
  description:
    "Search products using keywords and optional filters like color, gender, brand, and price.",
  inputSchema: z.object({
    keyword: z.string().describe("Semantic search term"),
    color: z.string().optional(),
    fit: z.string().optional(),
    brand: z.string().optional(),
    gender: z.string().optional(),
    category: z.string().optional(),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
  }),
  outputSchema: z.array(
    z.object({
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
    }),
  ),
  execute: async ({ keyword, ...filters }) => {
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

      const stringFilters = {
        color: filters.color,
        fit: filters.fit,
        brand: filters.brand,
        category: filters.category,
      };

      for (const [key, value] of Object.entries(stringFilters)) {
        if (value) {
          query += ` AND ${key} LIKE ?`;
          args.push(`%${value}%`);
        }
      }

      if (filters.minPrice !== undefined) {
        query += ` AND price >= ?`;
        args.push(filters.minPrice);
      }
      if (filters.maxPrice !== undefined) {
        query += ` AND price <= ?`;
        args.push(filters.maxPrice);
      }

      query += ` LIMIT 5`;

      const res = await turso.execute({ sql: query, args });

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
