import { createTool } from "@mastra/core/tools";
import { turso } from "../../db/turso";
import { qd } from "../../db/qdrant";
import { z } from "zod";

export const searchTool = createTool({
  id: "search-db",
  description: "Search clothing products by keyword. Returns up to 5 matches.",
  inputSchema: z.object({
    keyword: z.string().describe("keyword"),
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
      desc: z.string().optional(),
      images: z.any().optional(),
    }),
  ),
  execute: async (inputData) => {
    try {
      const embedRes = await fetch("http://localhost:8000/embed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: inputData.keyword }),
      });
      if (!embedRes.ok) {
        console.error("embedding failed:", await embedRes.text());
        return [];
      }
      const embedData = (await embedRes.json()) as { text: number[] | null };
      if (!embedData.text) {
        console.error("embedding response is empty");
        return [];
      }

      const searchResult = await qd.search("products", {
        vector: {
          name: "txt",
          vector: embedData.text,
        },
        limit: 5,
      });

      if (!searchResult.length) {
        return [];
      }

      const ids = searchResult.map((r) => r.id);

      const res = await turso.execute({
        sql: `
          SELECT id, url, title, brand, price, currency, color, fabric, fit, gender, category, desc, images
          FROM products
          WHERE id IN (${ids.map(() => "?").join(",")})
        `,
        args: ids,
      });

      if (!res.rows.length) return [];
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
        desc: (r.desc as string) || undefined,
        images: r.images ? r.images : undefined,
      }));
    } catch (err) {
      console.error("search failed:", err);
      return [];
    }
  },
});
