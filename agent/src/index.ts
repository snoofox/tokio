import { cfg } from "./config.js";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context, MiddlewareHandler, Next } from "hono";
import {
  type HonoBindings,
  type HonoVariables,
  MastraServer,
} from "@mastra/hono";
import { mastra } from "./mastra/index.js";
import { memory } from "./mastra/memory.js";
import type { MastraDBMessage } from "@mastra/core/agent";

const honoLogger = (): MiddlewareHandler => {
  const c = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    // status
    green: "\x1b[38;5;84m",
    blue: "\x1b[38;5;111m",
    yellow: "\x1b[38;5;220m",
    orange: "\x1b[38;5;215m",
    red: "\x1b[38;5;203m",
    // structural
    pipe: "\x1b[38;5;237m",
    gray: "\x1b[38;5;245m",
    muted: "\x1b[38;5;241m",
    cyan: "\x1b[38;5;80m",
  };

  const statusColor = (s: number) => {
    if (s >= 500) return c.red;
    if (s >= 400) return c.yellow;
    if (s >= 300) return c.blue;
    return c.green;
  };

  const methodColor = (m: string) =>
    ({
      GET: c.blue,
      POST: c.green,
      PUT: c.yellow,
      PATCH: c.orange,
      DELETE: c.red,
    })[m] ?? c.gray;

  const durColor = (ms: number) => {
    if (ms > 1000) return c.red;
    if (ms > 200) return c.yellow;
    return c.green;
  };

  const pad = (s: string | number, n: number, right = false) =>
    right ? String(s).padStart(n) : String(s).padEnd(n);

  const timestamp = () => {
    const d = new Date();
    return (
      [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0"),
      ].join("/") +
      " " +
      [
        String(d.getHours()).padStart(2, "0"),
        String(d.getMinutes()).padStart(2, "0"),
        String(d.getSeconds()).padStart(2, "0"),
      ].join(":")
    );
  };

  const SEP = `${c.pipe} │ ${c.reset}`;

  return async (ctx: Context, next: Next) => {
    const start = performance.now();
    await next();

    const ms = performance.now() - start;
    const status = ctx.res.status;
    const method = ctx.req.method;
    const path = ctx.req.path;
    const info = getConnInfo(ctx);
    const raw =
      ctx.req.header("x-forwarded-for")?.split(",")[0].trim() ??
      info.remote.address ??
      "127.0.0.1";
    const ip = raw === "::1" ? "127.0.0.1" : raw.replace(/^::ffff:/, "");

    const durStr = `${ms.toFixed(2).padStart(9)}ms`;
    const url = new URL(ctx.req.url);
    const qs = url.search ? `${c.muted}${url.search}${c.reset}` : "";

    console.log(
      [
        `${c.muted}${timestamp()}${c.reset}`,
        `${statusColor(status)}${c.bold}${pad(status, 3)}${c.reset}`,
        `${durColor(ms)}${durStr}${c.reset}`,
        `${c.muted}${pad(ip, 15, true)}${c.reset}`,
        `${methodColor(method)}${c.bold}${pad(method, 6)}${c.reset}`,
        `${c.gray}${path}${qs}`,
      ].join(SEP),
    );
  };
};

const app = new Hono<{ Bindings: HonoBindings; Variables: HonoVariables }>();
app.use("*", honoLogger());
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
