import { createTool } from "@mastra/core/tools";
import { turso } from "../../db/turso";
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
      images: z.array(z.string()).optional(),
    }),
  ),
  execute: async (inputData) => {
    try {
      const kw = `%${inputData.keyword.toLowerCase()}%`;
      const res = await turso.execute({
        sql: `
          SELECT id, url, title, brand, price, currency, color, fabric, fit, gender, category, desc, images
          FROM products
          WHERE available = 1
            AND (
              LOWER(title) LIKE ?1
              OR LOWER(brand) LIKE ?1
              OR LOWER(color) LIKE ?1
              OR LOWER(fabric) LIKE ?1
              OR LOWER(category) LIKE ?1
              OR LOWER(desc) LIKE ?1
            )
          ORDER BY id DESC
          LIMIT 5
        `,
        args: [kw],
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
        images: r.images ? (r.images as unknown as string[]) : undefined,
      }));
    } catch (err) {
      console.error("search failed:", err);
      return [];
    }
  },
});
