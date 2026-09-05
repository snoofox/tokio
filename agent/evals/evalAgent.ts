import { Agent } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { tokioAgent } from "../src/mastra/agents/tokio-agent.js";
import type { FixtureProduct } from "./scenarios.js";

// Keyword-sensitive mock ranking, exported for testing. Mirrors the real
// tool: websearch_to_tsquery('english', ...) drops stopwords, plain terms
// AND, and anything unmatched falls back to partial overlap, top 5 kept.
const stopwords = new Set(
  "a about above after again against all am an and any are as at be because been before being below between both but by can did do does doing don down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just like me more most my myself no nor not now of off on once only or other ought our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why with would you your yours yourself yourselves".split(
    " ",
  ),
);

export function rankByKeyword(keyword: string, pool: FixtureProduct[]) {
  const toks = keyword
    .toLowerCase()
    .replace(/,/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopwords.has(t));
  if (toks.length === 0) return [];
  const hay = (p: FixtureProduct) =>
    `${p.title} ${p.color ?? ""} ${p.fabric ?? ""} ${p.fit ?? ""} ${p.category ?? ""} ${p.caption ?? ""}`.toLowerCase();
  const scored = pool.map((p) => {
    return {
      p,
      hits: toks.filter((t) => hay(p).includes(t)).length,
    };
  });
  const full = scored.filter((s) => s.hits === toks.length);
  const base = full.length > 0 ? full : scored.filter((s) => s.hits > 0);
  return base
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 5)
    .map((s) => s.p);
}

export function buildEvalAgent(
  script: FixtureProduct[],
  keywordIndex?: Array<{ match: string; results: FixtureProduct[] }>,
) {
  const search = createTool({
    id: "search",
    description: "Search products using keywords and optional filters",
    inputSchema: z.object({
      keyword: z
        .string()
        .describe(
          "A comma-separated list of visual product characteristics. Example: 'black, leather, bomber jacket'. Maximum 5 words.",
        ),
      minPrice: z.number().int().nonnegative().optional(),
      maxPrice: z.number().int().positive().optional(),
      gender: z.enum(["male", "female", "unisex", "kids"]).optional(),
      currency: z.enum(["All", "USD", "INR"]).optional(),
    }),
    outputSchema: z.array(
      z.object({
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
        caption: z.string().optional(),
      }),
    ),
    execute: async ({ keyword }: { keyword?: string }) => {
      if (keywordIndex) {
        const k = String(keyword ?? "").toLowerCase();
        const hit = keywordIndex.find((e) => k.includes(e.match.toLowerCase()));
        if (hit) return rankByKeyword(String(keyword ?? ""), hit.results);
      }
      return rankByKeyword(String(keyword ?? ""), script);
    },
  });

  const wardrobe = createTool({
    id: "getWardrobe",
    description: "Fetch the user's owned items.",
    inputSchema: z.object({ category: z.string().optional() }),
    outputSchema: z.array(z.object({ id: z.number(), title: z.string() })),
    execute: async (_args, { requestContext }) => {
      const owns = (requestContext?.get as (k: string) => unknown)?.(
        "__owned",
      ) as { id: number; title: string }[] | undefined;
      return owns ?? [];
    },
  });

  const alert = createTool({
    id: "createPriceAlert",
    description: "Create a price drop alert.",
    inputSchema: z.object({
      productId: z.string(),
      targetPrice: z.number(),
    }),
    outputSchema: z.object({ message: z.string(), success: z.boolean() }),
    execute: async () => ({ message: "alert set", success: true }),
  });

  return new Agent({
    id: "tokio-eval",
    name: "Tokio Agent (eval)",
    instructions: async ({ requestContext }) => {
      const resolved = await tokioAgent.getInstructions({ requestContext });
      return String(resolved || "");
    },
    model: "openrouter/deepseek/deepseek-v4-flash-vision-exp",
    tools: { search, wardrobe, alert },
  });
}
