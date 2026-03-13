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

app.get("/", (c) => c.text("OK"));

function saveMsg(
  threadId: string,
  resourceId: string,
  role: "user" | "assistant",
  text: string,
  metadata?: Record<string, unknown>,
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

  const { resourceId, inputData } = body;
  let threadId = body.threadId || "";

  if (!threadId) {
    const thread = await memory.createThread({
      resourceId,
      title: inputData.userPrompt.slice(0, 60),
    });
    threadId = thread.id;
  }

  await saveMsg(threadId, resourceId, "user", inputData.userPrompt);

  const wf = mastra.getWorkflow("shoppingWorkflow");
  const run = await wf.createRun({ resourceId });
  const result = await run.start({ inputData });

  if (result.status === "suspended") {
    const products: Array<Record<string, unknown>> =
      (result.suspendPayload as any)?.["initial-search"]?.products ?? [];
    await saveMsg(
      threadId,
      resourceId,
      "assistant",
      `I found ${products.length} products for "${inputData.userPrompt}". Select one to find similar items.`,
      { products },
    );
    return c.json({ ...result, runId: run.runId, threadId });
  }

  const recommendations =
    result.status === "success" ? (result.result as any).recommendations : [];
  await saveMsg(
    threadId,
    resourceId,
    "assistant",
    `Found ${recommendations.length} products for "${inputData.userPrompt}".`,
    { recommendations },
  );
  return c.json({ ...result, runId: run.runId, threadId });
});

app.post("/api/workflow/deep-search/resume", async (c) => {
  const body = await c.req.json<{
    runId: string;
    threadId: string;
    resourceId: string;
    resumeData: { selectedProductId: string };
  }>();

  const { runId, threadId, resourceId, resumeData } = body;
  if (!runId) return c.json({ error: "runId required" }, 400);
  if (!resumeData?.selectedProductId)
    return c.json({ error: "selectedProductId required" }, 400);

  const wf = mastra.getWorkflow("shoppingWorkflow");
  const run = await wf.createRun({ runId });
  const result = await run.resume({ resumeData });

  if (result.status === "success") {
    const recommendations = (result.result as any).recommendations ?? [];
    await saveMsg(
      threadId,
      resourceId,
      "assistant",
      `Here are ${recommendations.length} similar products.`,
      { recommendations },
    );
  }

  return c.json({ ...result, runId, threadId });
});

serve({ fetch: app.fetch, port: cfg.port }, () => {
  console.log(`listening on :${cfg.port}`);
});
