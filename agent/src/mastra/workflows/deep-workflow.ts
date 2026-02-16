import { createStep } from "@mastra/core/workflows";
import { searchTool } from "../tools/tokio-tools";
import { sql } from "../../db/postgres";
import { qd } from "../../db/qdrant";
import { z } from "zod";

const searchStep = createStep({
  id: "search-products",
  inputSchema: z.object({
    queries: z.array(z.string()).describe("Multiple search variations"),
    currency: z.string(),
    gender: z.enum(["men", "women", "unisex"]),
    minPrice: z.number().int().optional(),
    maxPrice: z.number().int().optional(),
  }),
  outputSchema: z.object({
    products: z.array(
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
  }),
  execute: async ({ inputData, requestContext }) => {
    const { queries, currency, gender, minPrice, maxPrice } = inputData;
    const seen = new Set<number>();
    const results = [];

    for (const q of queries) {
      const products = await searchTool.execute(
        {
          keyword: q,
          currency,
          gender,
          minPrice,
          maxPrice,
        },
        { requestContext },
      );

      for (const p of products) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          results.push(p);
          if (results.length >= 4) break;
        }
      }
      if (results.length >= 4) break;
    }

    return { products: results };
  },
});
