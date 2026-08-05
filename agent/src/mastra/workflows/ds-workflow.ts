import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { search } from "../tools/tokio-tools";
import { parseJSON, parseQuery } from "../../utils.js";
import { sql } from "../../db/postgres";
import { Agent } from "@mastra/core/agent";

export const queryExtractorAgent = new Agent({
  id: "query-extractor",
  name: "Query Extractor",
  model: "openrouter/deepseek/deepseek-v4-flash-0731",
  instructions: `You are a shopping assistant.
<task>
Generate 4 short, distinct search queries based on the user's input.
</task>

<constraints>
- Each query must be exactly a comma-separated list of 2-5 visual characteristics.
- Example: "black, leather, bomber jacket".
- Do not use conversational phrases or abstract concepts.
- Extract any price constraints into minPrice and maxPrice.
- Extract gender if explicitly mentioned (e.g. "for my wife" -> female, "for my bf" -> male, "for my child" -> kids).
- Extract currency if explicitly mentioned (e.g. "in EUR" -> "EUR", "in any currency" -> "All").

</constraints>

<output_format>
Return a JSON object with a "queries" array of strings, and optional "minPrice", "maxPrice", "gender", and "currency" fields.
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
    currency: z.enum(["All", "USD", "INR"]),
    gender: z.enum(["male", "female", "unisex", "kids"]),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
  }),
  outputSchema: z.object({
    status: z.enum(["success", "gave_up"]),
    picks: z.array(PickSchema).optional(),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
    userPrompt: z.string().optional(),
    currency: z.enum(["All", "USD", "INR"]),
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
      const words = Array.from(
        new Set(
          triedKeywords
            .join(" ")
            .trim()
            .replace(/,/g, " ")
            .split(/\s+/)
            .filter(Boolean),
        ),
      );
      const qStr = words.join(" OR ");

      if (picks.length === 0)
        return {
          status: "gave_up" as const,
          currency,
          minPrice,
          maxPrice,
          userPrompt: qStr,
        };
      return {
        status: "success" as const,
        picks,
        currency,
        minPrice,
        maxPrice,
        userPrompt: qStr,
      };
    }

    const avoidText =
      triedKeywords.length > 0
        ? ` Avoid these terms: ${triedKeywords.join(", ")}.`
        : "";

    const promptContext = `[Context: User's local currency is ${currency}] `;
    const response = await mastra.getAgent("query-extractor").generate(
      [
        { role: "system", content: promptContext + avoidText },
        { role: "user", content: inputData.userPrompt },
      ],
      {
        activeTools: [],
        structuredOutput: {
          schema: z.object({
            queries: z.array(z.string()).max(4),
            minPrice: z.number().optional(),
            maxPrice: z.number().optional(),
            gender: z.enum(["male", "female", "unisex", "kids"]).optional(),
            currency: z.enum(["All", "USD", "INR"]).optional(),
          }),
        },
      },
    );

    const queries = response.object?.queries || [inputData.userPrompt];
    if (response.object?.minPrice !== undefined)
      minPrice = response.object.minPrice;
    if (response.object?.maxPrice !== undefined)
      maxPrice = response.object.maxPrice;

    const targetGender = response.object?.gender || gender;
    const targetCurrency = (response.object?.currency || currency) as
      "All" | "USD" | "INR";

    const newTriedKeywords = [...triedKeywords, ...queries];

    const seen = new Set<string>();
    const results: Product[] = [];

    if (search.execute) {
      const reqs = queries.map((q) =>
        search.execute!(
          {
            keyword: q,
            gender: targetGender,
            minPrice,
            maxPrice,
            currency: targetCurrency,
          },
          { requestContext, observe: (() => {}) as any },
        ),
      );
      const resArr = await Promise.all(reqs);

      let added = true;
      let i = 0;
      while (added && results.length < 4) {
        added = false;
        for (const products of resArr) {
          if (Array.isArray(products) && products.length > i) {
            added = true;
            const p = products[i];
            if (!seen.has(p.id)) {
              seen.add(p.id);
              results.push(p);
            }
          }
          if (results.length >= 4) break;
        }
        i++;
      }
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
    userPrompt: z.string().optional(),
    currency: z.enum(["All", "USD", "INR"]).optional(),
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

    const { picks, minPrice, maxPrice, userPrompt } = inputData;
    const productIds = picks.map((p) => p.productId);

    if (productIds.length === 0) return { recommendations: [] };

    interface PickRow {
      id: string;
      color: string | null;
      fabric: string | null;
      fit: string | null;
    }

    let picked: PickRow[] = [];
    try {
      picked = await sql<PickRow[]>`
        SELECT id, color, fabric, fit
        FROM products
        WHERE id = ANY(${productIds}::text[])
      `;
    } catch (err) {
      console.error("[deepSearchStep] picked query failed:", err);
      return { recommendations: [] };
    }

    if (!picked.length) return { recommendations: [] };

    const attrs: Record<string, Set<string>> = {};
    for (let i = 0; i < picks.length; i++) {
      const { attribute, productId } = picks[i];
      if (attribute === "Something else") continue;

      const row = picked.find((p) => p.id === productId);
      const field = attribute.toLowerCase();
      const val = row?.[field as keyof PickRow] as string | undefined | null;
      if (val) {
        if (!attrs[field]) attrs[field] = new Set();
        attrs[field].add(val);
      }
    }

    const conds = [
      sql`p.deleted_at IS NULL`,
      sql`p.status = 'Published'`,
      sql`p.id != ALL(${productIds}::text[])`,
    ];

    if (inputData.currency && inputData.currency !== "All") {
      conds.push(sql`p.currency = ${inputData.currency}`);
    }

    for (const [key, valSet] of Object.entries(attrs)) {
      const values = Array.from(valSet);
      if (values.length > 0) {
        conds.push(sql`${sql(key)} IN ${sql(values)}`);
      }
    }

    if (minPrice !== undefined) {
      conds.push(sql`p.price >= ${minPrice}`);
    }
    if (maxPrice !== undefined) {
      conds.push(sql`p.price <= ${maxPrice}`);
    }

    const whereClause = sql`WHERE ${conds.reduce((acc, c) => sql`${acc} AND ${c}`)}`;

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

    let res: ProductRow[] = [];
    try {
      const qStr = userPrompt ? parseQuery(userPrompt) : "";

      const ftsCte = qStr
        ? sql`,
        text_search AS (
          SELECT p.id, ROW_NUMBER() OVER(ORDER BY ts_rank(p.fts_document, websearch_to_tsquery('english', ${qStr})) DESC) as rank
          FROM products p
          WHERE ${[...conds, sql`p.fts_document @@ websearch_to_tsquery('english', ${qStr})`].reduce((acc, c) => sql`${acc} AND ${c}`)}
          ORDER BY rank
          LIMIT 50
        )`
        : sql``;

      const ftsUni = qStr ? sql`UNION SELECT id FROM text_search` : sql``;
      const ftsJoin = qStr
        ? sql`LEFT JOIN text_search t ON p.id = t.id`
        : sql``;
      const ftsScore = qStr ? sql`+ COALESCE(1.0 / (60 + t.rank), 0.0)` : sql``;

      res = await sql<ProductRow[]>`
        WITH avg_vec AS (
          SELECT avg(img_embedding) as avg_img, avg(txt_embedding) as avg_txt
          FROM products
          WHERE id = ANY(${productIds}::text[])
        ),
        img_vector_search AS (
          SELECT p.id, ROW_NUMBER() OVER(ORDER BY p.img_embedding <=> avg_vec.avg_img) as rank
          FROM products p, avg_vec
          ${whereClause}
          ORDER BY p.img_embedding <=> avg_vec.avg_img
          LIMIT 50
        ),
        txt_vector_search AS (
          SELECT p.id, ROW_NUMBER() OVER(ORDER BY p.txt_embedding <=> avg_vec.avg_txt) as rank
          FROM products p, avg_vec
          ${whereClause}
          ORDER BY p.txt_embedding <=> avg_vec.avg_txt
          LIMIT 50
        )
        ${ftsCte},
        combined_ids AS (
          SELECT id FROM img_vector_search
          UNION
          SELECT id FROM txt_vector_search
          ${ftsUni}
        )
        SELECT p.*, s.name as store_name, s.domain as store_domain,
               COALESCE(1.0 / (60 + iv.rank), 0.0) + COALESCE(1.0 / (60 + tv.rank), 0.0) ${ftsScore} as rrf_score
        FROM combined_ids c
        JOIN products p ON c.id = p.id
        LEFT JOIN stores s ON p.store_id = s.id
        LEFT JOIN img_vector_search iv ON p.id = iv.id
        LEFT JOIN txt_vector_search tv ON p.id = tv.id
        ${ftsJoin}
        ORDER BY rrf_score DESC
        LIMIT 50
      `;
    } catch (err) {
      console.error("[deepSearchStep] final query failed:", err);
      return { recommendations: [] };
    }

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
    userPrompt: z.string().min(1).max(2000),
    currency: z.enum(["All", "USD", "INR"]),
    gender: z.enum(["male", "female", "unisex", "kids"]),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
  }),
  outputSchema: z.object({
    recommendations: z.array(ProductSchema),
  }),
});

dsWorkflow.then(discoveryStep).then(deepSearchStep).commit();
