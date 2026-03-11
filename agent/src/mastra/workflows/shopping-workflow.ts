import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { searchTool } from "../tools/tokio-tools";
import { sql } from "../../db/postgres";
import { qd } from "../../db/qdrant";
import { tokioAgent } from "../agents/tokio-agent";
import { v5 as uuidv5 } from "uuid";

const NAMESPACE_DNS = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

function getQdrantId(productId: string): string {
  return uuidv5(productId, NAMESPACE_DNS);
}

const ProductSchema = z.object({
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
});

type Product = z.infer<typeof ProductSchema>;

const generateQueriesStep = createStep({
  id: "generate-queries",
  inputSchema: z.object({
    userPrompt: z.string(),
  }),
  outputSchema: z.object({
    queries: z.array(z.string()),
  }),
  execute: async ({ inputData }) => {
    const prompt = `Generate 4 short, distinct search queries (2–5 words max) for: "${inputData.userPrompt}". Focus on color, material, and garment type only—no gender, price, or qualifiers. Return only a JSON array of strings.`;

    const response = await tokioAgent.generate(prompt, {
      activeTools: [],
      structuredOutput: {
        schema: z.object({
          queries: z.array(z.string()).max(4),
        }),
      },
    });

    return { queries: response.object?.queries || [inputData.userPrompt] };
  },
});

const initialSearchStep = createStep({
  id: "initial-search",
  inputSchema: z.object({
    queries: z.array(z.string()),
    currency: z.string(),
    gender: z.enum(["men", "women", "unisex"]),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
  }),
  outputSchema: z.object({
    products: z.array(ProductSchema),
    selectedProductId: z.string().optional(),
  }),
  resumeSchema: z.object({
    selectedProductId: z.string(),
  }),
  execute: async ({ inputData, requestContext, suspend, resumeData }) => {
    if (!resumeData?.selectedProductId) {
      const { queries, currency, gender, minPrice, maxPrice } = inputData;
      const seen = new Set<string>();
      const results: Product[] = [];

      for (const q of queries) {
        if (!searchTool.execute) continue;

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

        if (Array.isArray(products)) {
          for (const p of products) {
            if (!seen.has(p.id)) {
              seen.add(p.id);
              results.push(p);
            }
            if (results.length >= 12) break;
          }
        }
        if (results.length >= 12) break;
      }

      if (results.length === 0) {
        throw new Error("No products found for your search");
      }

      return await suspend({
        products: results,
      });
    }

    return {
      products: [],
      selectedProductId: resumeData.selectedProductId,
    };
  },
});

const deepSearchStep = createStep({
  id: "deep-search",
  inputSchema: z.object({
    selectedProductId: z.string(),
  }),
  outputSchema: z.object({
    recommendations: z.array(ProductSchema),
  }),
  execute: async ({ inputData }) => {
    const { selectedProductId } = inputData;

    const qdrantId = getQdrantId(selectedProductId);

    const productVector = await qd.retrieve("products", {
      ids: [qdrantId],
      with_vector: true,
    });

    if (!productVector.length || !productVector[0].vector) {
      return { recommendations: [] };
    }

    // Get the img vector from the named vector structure
    const imgVector = (productVector[0].vector as any).img || (productVector[0].vector as any);

    const similar = await qd.search("products", {
      vector: { name: "img", vector: imgVector },
      limit: 50,
      with_payload: true,
    });

    // Get product IDs from payload (stored as "pid")
    const productIds = similar.map((s) => (s.payload as any)?.pid).filter(Boolean);

    if (productIds.length === 0) {
      return { recommendations: [] };
    }

    const res = await sql`
            SELECT p.*
            FROM unnest(${productIds}::text[]) WITH ORDINALITY AS t(id, ord)
            JOIN products p ON p.id = t.id
            ORDER BY t.ord
        `;

    const products = res.map((r) => ({
      id: String(r.id),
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
      images: r.images || undefined,
    }));

    return { recommendations: products };
  },
});

export const shoppingWorkflow = createWorkflow({
  id: "shopping-search",
  inputSchema: z.object({
    userPrompt: z.string(),
    currency: z.string(),
    gender: z.enum(["men", "women", "unisex"]),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
  }),
  outputSchema: z.object({
    recommendations: z.array(ProductSchema),
  }),
});

shoppingWorkflow
  .then(generateQueriesStep)
  .map(async ({ getStepResult, getInitData }) => {
    const queryResult = getStepResult(generateQueriesStep);
    const initData = getInitData<any>();
    return {
      queries: queryResult.queries,
      currency: initData.currency,
      gender: initData.gender,
      minPrice: initData.minPrice,
      maxPrice: initData.maxPrice,
    };
  })
  .then(initialSearchStep)
  .map(async ({ getStepResult }) => {
    const searchResult = getStepResult(initialSearchStep);
    return {
      selectedProductId: (searchResult as any).selectedProductId,
    };
  })
  .then(deepSearchStep)
  .commit();
