import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { search } from "../tools/tokio-tools";
import { parseJSON } from "../../utils.js";
import { sql } from "../../db/postgres";
import { Agent } from "@mastra/core/agent";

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
        { keyword: q, currency, gender, minPrice, maxPrice },
        { requestContext, observe: (() => {}) as any },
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
    const productIds = picks.map((p) => p.productId);

    if (productIds.length === 0) return { recommendations: [] };

    // Fetch picked products to get their attributes
    interface PickRow {
      id: string;
      color: string | null;
      fabric: string | null;
      fit: string | null;
    }
    const pickedProducts = await sql<PickRow[]>`
      SELECT id, color, fabric, fit
      FROM products
      WHERE id = ANY(${productIds}::text[])
    `;

    if (!pickedProducts.length) return { recommendations: [] };

    const attrValues: Record<string, Set<string>> = {};
    for (let i = 0; i < picks.length; i++) {
      const { attribute, productId } = picks[i];
      if (attribute === "Something else") continue;

      const row = pickedProducts.find((p) => p.id === productId);
      const fieldName = attribute.toLowerCase();
      const val = row?.[fieldName as keyof PickRow] as
        string | undefined | null;
      if (val) {
        if (!attrValues[fieldName]) attrValues[fieldName] = new Set();
        attrValues[fieldName].add(val);
      }
    }

    const conditions = [
      sql`p.available = true`,
      sql`p.deleted_at IS NULL`,
      sql`p.id != ALL(${productIds}::text[])`,
    ];

    for (const [key, valSet] of Object.entries(attrValues)) {
      const values = Array.from(valSet);
      if (values.length > 0) {
        conditions.push(sql`${sql(key)} IN ${sql(values)}`);
      }
    }

    if (minPrice !== undefined) {
      conditions.push(sql`p.price >= ${minPrice}`);
    }
    if (maxPrice !== undefined) {
      conditions.push(sql`p.price <= ${maxPrice}`);
    }

    const whereClause = sql`WHERE ${conditions.reduce((acc, c) => sql`${acc} AND ${c}`)}`;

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

    const res = await sql<ProductRow[]>`
      WITH avg_vec AS (
        SELECT avg(img_embedding) as avg_img, avg(txt_embedding) as avg_txt
        FROM products
        WHERE id = ANY(${productIds}::text[])
      )
      SELECT p.*, s.name as store_name, s.domain as store_domain
      FROM products p
      LEFT JOIN stores s ON p.store_id = s.id,
      avg_vec
      ${whereClause}
      ORDER BY (p.img_embedding <=> avg_vec.avg_img) + (p.txt_embedding <=> avg_vec.avg_txt)
      LIMIT 50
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
        typeof r.images === "string" ? parseJSON<string[]>(r.images) : r.images,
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
