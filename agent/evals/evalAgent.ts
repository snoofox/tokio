import { Agent } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { tokioAgent } from "../src/mastra/agents/tokio-agent.js";
import { think } from "../src/mastra/tools/tokio-tools.js";
import type { FixtureProduct } from "./scenarios.js";

/**
 * Builds an eval target that uses the REAL tokio system prompt (forwarded live
 * from tokioAgent.getInstructions) but drives the `search`/`wardrobe`/`alert`
 * tools with deterministic stubs. That way prompt edits land here automatically,
 * and search results are fully scripted (empty / wrong / 4-wrong-1-right / good).
 */
export function buildEvalAgent(script: FixtureProduct[]) {
  const search = createTool({
    id: "search",
    description:
      "Search products using keywords and optional filters",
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
    execute: async () => {
      // Return the same scripted set on every call — retry is the model's choice.
      return script;
    },
  });

  const wardrobe = createTool({
    id: "getWardrobe",
    description: "Fetch the user's owned items.",
    inputSchema: z.object({ category: z.string().optional() }),
    outputSchema: z.array(z.object({ id: z.number(), title: z.string() })),
    /* empty wardrobe scenario toggle handled by callers via requestContext */
    execute: async (_args, { requestContext }) => {
      const owns = (requestContext?.get as (k: string) => unknown)?.("__owned") as
        | { id: number; title: string }[]
        | undefined;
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
    model: "openrouter/deepseek/deepseek-v4-flash-0731",
    tools: { think, search, wardrobe, alert },
  });
}