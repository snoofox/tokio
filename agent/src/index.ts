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

interface DiscoverySuspend {
  phase: "pick" | "attribute";
  round: number;
  products?: Array<Record<string, unknown>>;
  picks: Array<{ productId: string; attribute: string }>;
  pendingProductId?: string;
}

interface SuspendPayload {
  discovery?: DiscoverySuspend;
}

interface WorkflowResult {
  recommendations: Array<Record<string, unknown>>;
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

  if (threadId) {
    const existing = await memory.getThreadById({ threadId });
    if (!existing) {
      await memory.createThread({
        threadId,
        resourceId,
        title: inputData.userPrompt.slice(0, 60),
      });
    }
  } else {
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
    const sp = result.suspendPayload as SuspendPayload;
    const disc = sp.discovery!;
    if (disc.phase === "pick") {
      const products = disc.products ?? [];
      await saveMsg(
        threadId,
        resourceId,
        "assistant",
        `Round 1 of 3: Here are some products. Pick one you like, or tap Skip.`,
        { products, round: disc.round, phase: "pick", deepSearchId: run.runId },
      );
    } else {
      await saveMsg(
        threadId,
        resourceId,
        "assistant",
        `What do you like about this product?`,
        { round: disc.round, phase: "attribute", deepSearchId: run.runId },
      );
    }
    return c.json({ ...result, runId: run.runId, threadId });
  }

  const recommendations =
    result.status === "success"
      ? (result.result as WorkflowResult).recommendations
      : [];
  await saveMsg(
    threadId,
    resourceId,
    "assistant",
    `I found ${recommendations.length} similar items for you:`,
    { recommendations, deepSearchId: run.runId },
  );
  return c.json({ ...result, runId: run.runId, threadId });
});

app.post("/api/workflow/deep-search/resume", async (c) => {
  const body = await c.req.json<{
    runId: string;
    threadId: string;
    resourceId: string;
    resumeData: {
      action?: "select" | "skip" | "attribute";
      productId?: string;
      attribute?: string;
    };
  }>();

  const { runId, threadId, resourceId, resumeData } = body;
  if (!runId) return c.json({ error: "runId required" }, 400);

  if (threadId) {
    const existing = await memory.getThreadById({ threadId });
    if (!existing) {
      await memory.createThread({
        threadId,
        resourceId,
        title: "Deep Search",
      });
    }
  }

  const wf = mastra.getWorkflow("shoppingWorkflow");
  const run = await wf.createRun({ runId });
  const result = await run.resume({ resumeData });

  if (result.status === "success") {
    const recommendations =
      (result.result as WorkflowResult).recommendations ?? [];
    await saveMsg(
      threadId,
      resourceId,
      "assistant",
      `I found ${recommendations.length} similar items for you:`,
      { recommendations, deepSearchId: runId },
    );
  } else if (result.status === "suspended") {
    const sp = result.suspendPayload as SuspendPayload;
    const disc = sp.discovery;
    if (disc?.phase === "pick") {
      const products = disc.products ?? [];
      await saveMsg(
        threadId,
        resourceId,
        "assistant",
        `Round ${disc.round} of 3: Here are some new options. Pick one or tap Skip.`,
        { products, round: disc.round, phase: "pick", deepSearchId: runId },
      );
    } else if (disc?.phase === "attribute") {
      await saveMsg(
        threadId,
        resourceId,
        "assistant",
        `What do you like about this product?`,
        { round: disc.round, phase: "attribute", deepSearchId: runId },
      );
    }
  } else {
    await saveMsg(
      threadId,
      resourceId,
      "assistant",
      `Sorry, I couldn't find the perfect match this time.`,
      { deepSearchId: runId },
    );
  }

  return c.json({ ...result, runId, threadId });
});

serve({ fetch: app.fetch, port: cfg.port }, () => {
  console.log(`listening on :${cfg.port}`);
});
