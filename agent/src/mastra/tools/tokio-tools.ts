import { createTool } from "@mastra/core/tools";
import { turso } from "../../db/turso";
import { qd } from "../../db/qdrant";
import { z } from "zod";

export const searchTool = createTool({
  id: "search",
  description:
    "Search products using keywords and optional filters like gender and price range.",
  inputSchema: z.object({
    keyword: z.string().describe("Semantic search term for finding products"),
    gender: z
      .enum(["male", "female", "unisex"])
      .optional()
      .describe("Product gender category. Valid values: male, female, unisex"),
    minPrice: z.number().int().optional(),
    maxPrice: z.number().int().optional(),
  }),
  outputSchema: z.array(
    z.object({
      id: z.number().describe("Unique product identifier"),
      url: z.string().describe("Product page URL"),
      title: z.string().describe("Product title/name"),
      brand: z.string().describe("Brand or manufacturer name"),
      price: z.number().describe("Product price in smallest currency unit"),
      currency: z.string().describe("ISO currency code (e.g., INR)"),
      color: z
        .string()
        .optional()
        .describe("Primary product color if available"),
      fabric: z
        .string()
        .optional()
        .describe("Material/fabric type if available"),
      fit: z
        .string()
        .optional()
        .describe("Fit style (e.g., slim, regular, loose) if available"),
      gender: z
        .string()
        .optional()
        .describe("Target gender: male, female, or unisex"),
      category: z
        .string()
        .optional()
        .describe("Product category (e.g., shirt, pants, shoes)"),
      images: z.any().optional().describe("Product images data"),
    }),
  ),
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
