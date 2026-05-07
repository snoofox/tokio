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
import { RequestContext } from "@mastra/core/request-context";
import type { MastraDBMessage, MastraMessageContentV2, MastraMessagePart } from "@mastra/core/agent";
import { streamSSE } from "hono/streaming";
import { authMiddleware } from "./middleware/auth.js";
import { rateLimitMiddleware } from "./middleware/limiter.js";

type AppEnv = {
  Bindings: HonoBindings;
  Variables: HonoVariables & { uid: string; remaining: number };
};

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

function normalizeGender(g?: string): "men" | "women" | "unisex" {
  const s = String(g || "").toLowerCase();
  if (s.startsWith("m") || s.includes("boy")) return "men";
  if (s.startsWith("w") || s.startsWith("f") || s.includes("girl")) return "women";
  return "unisex";
}

const app = new Hono<AppEnv>();
app.use("/*", honoLogger());
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["*"],
    allowMethods: ["POST", "GET", "OPTIONS", "PUT", "DELETE"],
    maxAge: 86400,
  }),
);

const server = new MastraServer({ app, mastra });
await server.init();


app.get("/", (c) => c.text("OK"));

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  | { type: "product_list"; products: unknown[]; source: "search" | "deep_search" }
  | { type: "deep_search"; runId: string; stage: "pick" | "attribute" | "similar"; round: number; products: unknown[] }
  | { type: "shared_product"; product: unknown };

function toContentBlocks(content: MastraMessageContentV2): ContentBlock[] {
  const blocks: ContentBlock[] = [];

  for (const p of content.parts) {
    const part = p as any;
    if (part.type === "text" && typeof part.text === "string") {
      blocks.push({ type: "text", text: part.text });
    } else if (part.type === "image" || part.type === "image_url") {
      const url = part.image_url?.url || part.image;
      if (typeof url === "string") {
        blocks.push({ type: "image_url", image_url: { url } });
      }
    } else if (part.type === "shared_product") {
      blocks.push({ type: "shared_product", product: part.product });
    } else if (part.type === "tool-invocation" && "toolInvocation" in part) {
      const inv = part.toolInvocation;
      if (inv.toolName === "searchTool" && Array.isArray(inv.result)) {
        blocks.push({ type: "product_list", products: inv.result, source: "search" });
      }
    }
  }

  const meta = content.metadata;
  if (meta) {
    if (meta["sharedProduct"]) blocks.push({ type: "shared_product", product: meta["sharedProduct"] });
    const dsId = meta["deepSearchId"];
    if (typeof dsId === "string") {
      const phase = meta["phase"];
      const stage = phase === "pick" ? "pick" : phase === "attribute" ? "attribute" : "similar";
      blocks.push({
        type: "deep_search",
        runId: dsId,
        stage,
        round: typeof meta["round"] === "number" ? meta["round"] : 0,
        products: Array.isArray(meta["products"]) ? meta["products"] : Array.isArray(meta["recommendations"]) ? meta["recommendations"] : [],
      });
    }
  }

  return blocks;
}

app.get("/api/chat/history", authMiddleware(), async (c) => {
  const threadId = c.req.query("id");
  const uidStr = String(c.get("uid"));

  let targetThreadId = threadId;
  if (!targetThreadId) {
    const { threads } = await memory.listThreads({ filter: { resourceId: uidStr }, perPage: 1, orderBy: { field: "updatedAt", direction: "DESC" } });
    if (threads.length > 0) targetThreadId = threads[0].id;
  }

  if (!targetThreadId) {
    return c.json({ messages: [], threadId: "" });
  }

  const { messages: msgs } = await memory.recall({ threadId: targetThreadId });

  const dsIndex: Record<string, number> = {};
  const formattedMessages: { id: string; role: string; content: ContentBlock[]; createdAt: Date }[] = [];

  for (const m of msgs) {
    const blocks = toContentBlocks(m.content);
    const msg = { id: m.id, role: m.role, content: blocks, createdAt: m.createdAt };

    if (m.role === "assistant") {
      let replaced = false;
      for (const b of blocks) {
        if (b.type === "deep_search") {
          if (dsIndex[b.runId] !== undefined) {
            formattedMessages[dsIndex[b.runId]] = msg;
            replaced = true;
            break;
          }
          dsIndex[b.runId] = formattedMessages.length;
          break;
        }
      }
      if (replaced) continue;
    }

    formattedMessages.push(msg);
  }

  return c.json({ messages: formattedMessages, threadId: targetThreadId });
});

app.get("/api/chat/threads", authMiddleware(), async (c) => {
  const uidStr = String(c.get("uid"));
  const { threads } = await memory.listThreads({
    filter: { resourceId: uidStr },
    orderBy: { field: "updatedAt", direction: "DESC" },
  });
  return c.json(threads);
});

app.delete("/api/chat/threads/:id", authMiddleware(), async (c) => {
  const threadId = c.req.param("id");
  console.log(`Deleting thread: ${threadId}`);
  try {
    await memory.deleteThread(threadId);
    console.log(`Successfully deleted thread: ${threadId}`);
    return c.json({ success: true });
  } catch (error) {
    console.error(`Failed to delete thread ${threadId}:`, error);
    return c.json({ success: false, error: (error as Error).message }, 500);
  }
});

app.post("/api/chat", authMiddleware(), rateLimitMiddleware("chat"), async (c) => {
  const body = await c.req.json();
  const messages = body.messages || [];
  const threadId = body.threadId || memory.generateId();
  const uid = c.get("uid");
  const remaining = c.get("remaining") as number;

  const lastMsg = messages[messages.length - 1];
  const sharedProduct = lastMsg?.content?.find((p: any) => p.type === "shared_product")?.product;

  const cleanedMessages = messages.map((m: any) => ({
    ...m,
    content: Array.isArray(m.content)
      ? m.content.filter((p: any) => p.type !== "shared_product")
      : m.content,
  }));

  const requestContext = new RequestContext({
    userId: String(uid),
    ...body.context,
    userGender: normalizeGender(body.context?.userGender),
    sharedProduct: sharedProduct || body.context?.sharedProduct,
  });

  const agent = mastra.getAgent("tokioAgent");
  try {
    const result = await agent.stream(cleanedMessages, {
      memory: { resource: String(uid), thread: threadId },
      requestContext,
      abortSignal: c.req.raw.signal,
    });

  return streamSSE(c, async (stream) => {
    await stream.writeSSE({ event: "remaining", data: String(remaining) });

    try {
      for await (const chunk of result.fullStream) {
        if (chunk.type === "text-delta") {
          await stream.writeSSE({
            data: JSON.stringify({ choices: [{ delta: { content: chunk.payload.text } }] })
          });
        } else if (chunk.type === "tool-result") {
          if (chunk.payload.toolName === "searchTool" && Array.isArray(chunk.payload.result) && chunk.payload.result.length === 0) {
            continue;
          }
          await stream.writeSSE({
            data: JSON.stringify({ choices: [{ delta: { tool_result: chunk.payload.result, tool_name: chunk.payload.toolName } }] })
          });
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        console.error("stream error", e);
      }
    }
    await stream.writeSSE({ data: "[DONE]" });
  });
  } catch (err) {
    console.error("Chat failed:", err);
    return c.json({ error: (err as Error).message }, 500);
  }
});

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
    .then(() => { });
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

app.post("/api/workflow/deep-search", authMiddleware(), rateLimitMiddleware("deep_search"), async (c) => {
  try {
    const body = await c.req.json<{
      threadId?: string;
      inputData: {
        userPrompt: string;
        currency: string;
        gender: string;
        minPrice?: number;
        maxPrice?: number;
      };
    }>();

    const resourceId = String(c.get("uid"));
    const remaining = c.get("remaining");
    const inputData = {
      ...body.inputData,
      gender: normalizeGender(body.inputData.gender),
    };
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
      return c.json({ ...result, runId: run.runId, threadId, remaining });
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
    return c.json({ ...result, runId: run.runId, threadId, remaining });
  } catch (err) {
    console.error("Deep search failed:", err);
    return c.json({ error: (err as Error).message }, 500);
  }
});

app.post("/api/workflow/deep-search/resume", authMiddleware(), async (c) => {
  const body = await c.req.json<{
    runId: string;
    threadId: string;
    resumeData: {
      action?: "select" | "skip" | "attribute";
      productId?: string;
      attribute?: string;
    };
  }>();

  const resourceId = String(c.get("uid"));
  const { runId, threadId, resumeData } = body;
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
