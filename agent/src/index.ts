import { cfg } from "./config.js";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import {
  type HonoBindings,
  type HonoVariables,
  MastraServer,
} from "@mastra/hono";
import { mastra } from "./mastra/index.js";
import { memory } from "./mastra/memory.js";
import type { MastraDBMessage } from "@mastra/core/agent";

const app = new Hono<{ Bindings: HonoBindings; Variables: HonoVariables }>();

app.use("*", logger());
app.use(
  "*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["POST", "GET", "OPTIONS"],
  }),
);

const server = new MastraServer({ app, mastra });
await server.init();

app.get("/", (c) => c.text("Hello Hono!"));

function saveMsg(
  threadId: string,
  resourceId: string,
  role: "user" | "assistant",
  text: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  return memory
    .saveMessages({
      messages: [
        {
          id: memory.generateId(),
          role,
          content: {
            format: 2,
            parts: [{ type: "text", text }],
            ...(metadata ? { metadata } : {}),
          },
          createdAt: new Date(),
          threadId,
          resourceId,
        } satisfies MastraDBMessage,
      ],
    })
    .then(() => {});
}

app.post("/api/workflow/deep-search", async (c) => {
  const body = await c.req.json<{
    threadId?: string;
    resourceId: string;
    inputData: {
      userPrompt: string;
      currency: string;
      gender: "men" | "women" | "unisex";
      minPrice?: number;
      maxPrice?: number;
    };
  }>();

  let threadId = body.threadId || "";
  const { resourceId, inputData } = body;

  if (!threadId) {
    const thread = await memory.createThread({
      resourceId,
      title: inputData.userPrompt.slice(0, 60),
    });
    threadId = thread.id;
  }

  await saveMsg(threadId, resourceId, "user", inputData.userPrompt);

  const workflow = mastra.getWorkflow("shoppingWorkflow");
  const run = await workflow.createRun();
  const result = await run.start({ inputData });

  if (result.status === "suspended") {
    const products: Array<Record<string, unknown>> =
      result.suspendPayload?.["initial-search"]?.products ?? [];

    await saveMsg(
      threadId,
      resourceId,
      "assistant",
      `I found ${products.length} products for "${inputData.userPrompt}". Select one to find similar items.`,
      { products, deepSearchRunId: run.runId }
    );

    return c.json({ ...result, runId: run.runId, threadId });
  }

  const recommendations: Array<Record<string, unknown>> =
    result.status === "success" ? result.result.recommendations : [];

  await saveMsg(
    threadId,
    resourceId,
    "assistant",
    `Found ${recommendations.length} products for "${inputData.userPrompt}".`,
    { recommendations }
  );

  return c.json({ ...result, runId: run.runId, threadId });
});

app.post("/api/workflow/deep-search/save-result", async (c) => {
  const body = await c.req.json<{
    threadId: string;
    resourceId: string;
    content: string;
    recommendations: Array<Record<string, unknown>>;
  }>();

  const { threadId, resourceId, content, recommendations } = body;

  await saveMsg(
    threadId,
    resourceId,
    "assistant",
    content,
    { recommendations }
  );

  return c.json({ success: true });
});

const port = cfg.port;
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Server running on http://localhost:${port}`);
});
