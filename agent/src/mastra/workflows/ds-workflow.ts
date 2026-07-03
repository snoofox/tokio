import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { search } from "../tools/tokio-tools";
import { parseJSON } from "../../utils.js";
import { sql } from "../../db/postgres";
import { qd } from "../../db/qdrant";
import { Agent } from "@mastra/core/agent";
import { v5 as uuidv5 } from "uuid";

export const queryExtractorAgent = new Agent({
  id: "query-extractor",
  name: "Query Extractor",
  model: "manifest/manifest/auto",
  instructions: `You are a shopping assistant.
<task>
Generate 4 short, distinct search queries based on the user's input.
</task>

<constraints>
- Each query must be exactly a comma-separated list of 2-5 visual characteristics.
- Example: "black, leather, bomber jacket".
- Do not use conversational phrases or abstract concepts.
- Extract any price constraints into minPrice and maxPrice.
</constraints>

<output_format>
Return a JSON object with a "queries" array of strings, and optional "minPrice" and "maxPrice" numbers.
</output_format>`,
});

const NAMESPACE_DNS = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

function getQdrantId(productId: string): string {
  return uuidv5(productId, NAMESPACE_DNS);
}

const AttributeEnum = z.enum(["Color", "Fabric", "Fit", "Something else"]);
type Attribute = z.infer<typeof AttributeEnum>;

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
  images: z.unknown().optional(),
});

type Product = z.infer<typeof ProductSchema>;

const PickSchema = z.object({
  productId: z.string(),
  attribute: AttributeEnum,
});

interface DiscoverySuspendData {
  phase: "pick" | "attribute";
  round: number;
  triedKeywords: string[];
  picks: Array<{ productId: string; attribute: Attribute }>;
  pendingProductId?: string;
  minPrice?: number;
  maxPrice?: number;
}

const discoveryStep = createStep({
  id: "discovery",
  inputSchema: z.object({
    userPrompt: z.string(),
    currency: z.string(),
    gender: z.enum(["male", "female", "other"]),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
  }),
  outputSchema: z.object({
    status: z.enum(["success", "gave_up"]),
    picks: z.array(PickSchema).optional(),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
  }),
  resumeSchema: z.object({
    action: z.enum(["select", "skip", "attribute"]),
    productId: z.string().optional(),
    attribute: AttributeEnum.optional(),
  }),
  execute: async ({
    inputData,
    requestContext,
    suspend,
    resumeData,
    suspendData,
    mastra,
  }) => {
    const sd = suspendData as DiscoverySuspendData | undefined;

    let phase: "pick" | "attribute" = sd?.phase ?? "pick";
    let round = sd?.round ?? 1;
    let triedKeywords: string[] = sd?.triedKeywords ?? [];
    let picks: Array<{ productId: string; attribute: Attribute }> =
      sd?.picks ?? [];
    let pendingProductId: string | undefined = sd?.pendingProductId;
    let minPrice: number | undefined = sd?.minPrice ?? inputData.minPrice;
    let maxPrice: number | undefined = sd?.maxPrice ?? inputData.maxPrice;

    if (resumeData) {
      if (
        resumeData.action === "attribute" &&
        resumeData.attribute &&
        pendingProductId
      ) {
        picks = [
          ...picks,
          { productId: pendingProductId, attribute: resumeData.attribute },
        ];
        pendingProductId = undefined;
        round += 1;
        phase = "pick";
      } else if (resumeData.action === "select" && resumeData.productId) {
        pendingProductId = resumeData.productId;
        phase = "attribute";
      } else if (resumeData.action === "skip") {
        round += 1;
        phase = "pick";
      }
    }

    if (phase === "attribute" && pendingProductId) {
      return await suspend({
        phase: "attribute",
        round,
        picks,
        pendingProductId,
        triedKeywords,
        minPrice,
        maxPrice,
      });
    }

    const { currency, gender } = inputData;
    const reqCtx =
      requestContext ||
      ({
        get: (k: string) =>
          k === "userCurrency"
            ? currency
            : k === "userGender"
              ? gender
              : undefined,
        set: () => {},
      } as any);
    reqCtx.set("userCurrency", currency);
    reqCtx.set("userGender", gender);

    if (round > 3) {
      if (picks.length === 0)
        return { status: "gave_up" as const, minPrice, maxPrice };
      return { status: "success" as const, picks, minPrice, maxPrice };
    }

    const avoidText =
      triedKeywords.length > 0
        ? ` Avoid these terms: ${triedKeywords.join(", ")}.`
        : "";

    const promptContext = `[Context: User's local currency is ${currency}] `;
    const response = await mastra
      .getAgent("query-extractor")
      .generate(promptContext + inputData.userPrompt + avoidText, {
        activeTools: [],
        structuredOutput: {
          schema: z.object({
            queries: z.array(z.string()).max(4),
            minPrice: z.number().optional(),
            maxPrice: z.number().optional(),
          }),
        },
      });

    const queries = response.object?.queries || [inputData.userPrompt];
    if (response.object?.minPrice !== undefined)
      minPrice = response.object.minPrice;
    if (response.object?.maxPrice !== undefined)
      maxPrice = response.object.maxPrice;

    const newTriedKeywords = [...triedKeywords, ...queries];

    const seen = new Set<string>();
    const results: Product[] = [];

    for (const q of queries) {
      if (!search.execute) continue;
      const products = await search.execute(
        { keyword: q, minPrice, maxPrice },
        { requestContext: reqCtx },
      );
      if (Array.isArray(products)) {
        for (const p of products) {
          if (!seen.has(p.id)) {
            seen.add(p.id);
            results.push(p);
          }
          if (results.length >= 4) break;
        }
      }
      if (results.length >= 4) break;
    }

    return await suspend({
      phase: "pick",
      round,
      products: results,
      triedKeywords: newTriedKeywords,
      picks,
      minPrice,
      maxPrice,
    });
  },
});

const deepSearchStep = createStep({
  id: "deep-search",
  inputSchema: z.object({
    status: z.enum(["success", "gave_up"]),
    picks: z.array(PickSchema).optional(),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
  }),
  outputSchema: z.object({
    recommendations: z.array(ProductSchema),
  }),
  execute: async ({ inputData }) => {
    if (
      inputData.status === "gave_up" ||
      !inputData.picks ||
      inputData.picks.length === 0
    ) {
      return { recommendations: [] };
    }

    const { picks, minPrice, maxPrice } = inputData;
    const qdrantIds = picks.map((p) => getQdrantId(p.productId));

    const productVectors = await qd.retrieve("products", {
      ids: qdrantIds,
      with_payload: true,
      with_vector: true,
    });

    if (!productVectors.length) return { recommendations: [] };

    const attrValues: Record<string, Set<string>> = {};
    for (let i = 0; i < picks.length; i++) {
      const { attribute, productId } = picks[i];
      if (attribute === "Something else") continue;

      const qdrantId = getQdrantId(productId);
      const vector = productVectors.find((v) => v.id === qdrantId);

      const fieldName = attribute.toLowerCase();
      const payload = vector?.payload as Record<string, string> | undefined;
      const val = payload?.[fieldName];
      if (val) {
        if (!attrValues[fieldName]) attrValues[fieldName] = new Set();
        attrValues[fieldName].add(val);
      }
    }

    type QdrantCondition =
      | { key: string; match: { value: string | number } }
      | { key: string; range: { gte?: number; lte?: number } }
      | { should: Array<{ key: string; match: { value: string | number } }> };

    const mustClauses: QdrantCondition[] = [];
    for (const [key, valSet] of Object.entries(attrValues)) {
      const values = Array.from(valSet);
      if (values.length === 1) {
        mustClauses.push({ key, match: { value: values[0] } });
      } else {
        mustClauses.push({
          should: values.map((v) => ({ key, match: { value: v } })),
        });
      }
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      const range: { gte?: number; lte?: number } = {};
      if (minPrice !== undefined) range.gte = minPrice;
      if (maxPrice !== undefined) range.lte = maxPrice;
      mustClauses.push({ key: "price", range });
    }

    const filter = mustClauses.length > 0 ? { must: mustClauses } : undefined;

    const similar = await qd.recommend("products", {
      using: "img",
      positive: qdrantIds,
      filter,
      limit: 50,
      with_payload: true,
    });

    const productIds = similar
      .map((s) => (s.payload as { pid?: string } | undefined)?.pid)
      .filter((id): id is string => !!id);

    if (productIds.length === 0) return { recommendations: [] };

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
      images?: string | any[];
      store_name?: string;
      store_domain?: string;
    }

    const res = await sql<ProductRow[]>`
      SELECT p.*, s.name as store_name, s.domain as store_domain
      FROM unnest(${productIds}::text[]) WITH ORDINALITY AS t(id, ord)
      JOIN products p ON p.id = t.id
      LEFT JOIN stores s ON p.store_id = s.id
      WHERE p.available = true
      ORDER BY t.ord
    `;

    const products = res.map((r) => ({
      id: String(r.id),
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
      images:
        typeof r.images === "string" ? parseJSON<any>(r.images) : r.images,
    }));

    return { recommendations: products };
  },
});

export const dsWorkflow = createWorkflow({
  id: "ds-workflow",
  inputSchema: z.object({
    userPrompt: z.string(),
    currency: z.string(),
    gender: z.enum(["male", "female", "other"]),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
  }),
  outputSchema: z.object({
    recommendations: z.array(ProductSchema),
  }),
});

dsWorkflow.then(discoveryStep).then(deepSearchStep).commit();
