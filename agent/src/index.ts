import { cfg } from "./config.js";
import { parseGender, parseJSON } from "./utils.js";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context, MiddlewareHandler, Next } from "hono";
import { z } from "zod";
import { mastra } from "./mastra/index.js";
import { memory } from "./mastra/memory.js";
import { RequestContext } from "@mastra/core/request-context";
import { sql } from "./db/postgres.js";
import type {
  MastraDBMessage,
  UIMessageWithMetadata,
} from "@mastra/core/agent";
import { streamSSE } from "hono/streaming";
import { authMiddleware } from "./middleware/auth.js";
import { rateLimitMiddleware, spendTokens } from "./middleware/limiter.js";

const activeChats = new Set<string>();

const CHAT_TIMEOUT_MS = 300_000;
const WORKFLOW_TIMEOUT_MS = 300_000;

async function runWorkflowWithTimeout<T>(
  run: { cancel: () => Promise<void> },
  p: Promise<T>,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("workflow timed out")),
      WORKFLOW_TIMEOUT_MS,
    );
  });
  try {
    return await Promise.race([p, timeout]);
  } catch (err) {
    await run.cancel().catch(() => {});
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const chatBodySchema = z.object({
  threadId: z.string().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant", "system"]),
        content: z.string().or(z.array(z.any())),
      }),
    )
    .min(1, "no messages"),
});

const deepSearchBodySchema = z.object({
  threadId: z.string().optional(),
  inputData: z.object({
    userPrompt: z.string().min(1).max(2000),
    currency: z.enum(["All", "USD", "INR"]),
    gender: z.string().max(50),
    minPrice: z.number().nonnegative().optional(),
    maxPrice: z.number().positive().optional(),
  }),
});

type Attachment = { url: string; contentType?: string; name?: string };

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  | {
      type: "product_list";
      products: unknown[];
      source: "search" | "deep_search";
    }
  | {
      type: "deep_search";
      runId: string;
      stage: "pick" | "attribute" | "similar";
      round: number;
      products: unknown[];
    }
  | { type: "shared_product"; product: unknown };

const honoLogger = (): MiddlewareHandler => {
  const col = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    green: "\x1b[38;5;84m",
    blue: "\x1b[38;5;111m",
    yellow: "\x1b[38;5;220m",
    orange: "\x1b[38;5;215m",
    red: "\x1b[38;5;203m",
    pipe: "\x1b[38;5;237m",
    gray: "\x1b[38;5;245m",
    muted: "\x1b[38;5;241m",
    cyan: "\x1b[38;5;80m",
  };

  const pad = (s: string | number, n: number, right = false) =>
    right ? String(s).padStart(n) : String(s).padEnd(n);

  return async (ctx: Context, next: Next) => {
    const start = performance.now();
    await next();

    const ms = performance.now() - start;
    const status = ctx.res.status;
    const method = ctx.req.method;

    const sCol =
      status >= 500
        ? col.red
        : status >= 400
          ? col.yellow
          : status >= 300
            ? col.blue
            : col.green;
    const mCol =
      (
        {
          GET: col.blue,
          POST: col.green,
          PUT: col.yellow,
          PATCH: col.orange,
          DELETE: col.red,
        } as Record<string, string>
      )[method] ?? col.gray;
    const dCol = ms > 1000 ? col.red : ms > 200 ? col.yellow : col.green;

    const d = new Date();
    const ts =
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
      ].join(":");

    const info = getConnInfo(ctx);
    const raw =
      ctx.req.header("cf-connecting-ip") ??
      ctx.req.header("x-forwarded-for")?.split(",")[0].trim() ??
      info.remote.address ??
      "127.0.0.1";
    const ip = raw === "::1" ? "127.0.0.1" : raw.replace(/^::ffff:/, "");

    const url = new URL(ctx.req.url);
    const qs = url.search ? `${col.muted}${url.search}${col.reset}` : "";
    const sep = `${col.pipe} │ ${col.reset}`;

    console.log(
      [
        `${col.muted}${ts}${col.reset}`,
        `${sCol}${col.bold}${pad(status, 3)}${col.reset}`,
        `${dCol}${`${ms.toFixed(2).padStart(9)}ms`}${col.reset}`,
        `${col.muted}${pad(ip, 15, true)}${col.reset}`,
        `${mCol}${col.bold}${pad(method, 6)}${col.reset}`,
        `${col.gray}${ctx.req.path}${qs}`,
      ].join(sep),
    );
  };
};

const app = new Hono<{ Variables: { uid: string } }>();
if (process.env.APP_ENV !== "test") {
  app.use("/*", honoLogger());
}
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["*"],
    exposeHeaders: ["WWW-Authenticate"],
    allowMethods: ["POST", "GET", "OPTIONS", "PUT", "DELETE"],
    maxAge: 86400,
  }),
);

app.get("/", (c) => c.text("OK"));

app.get("/api/chat/history", authMiddleware(), async (c) => {
  const threadId = c.req.query("id");
  const uid = String(c.get("uid"));

  let targetId = threadId;
  if (!targetId) {
    const { threads } = await memory.listThreads({
      filter: { resourceId: uid },
      perPage: 1,
      orderBy: { field: "updatedAt", direction: "DESC" },
    });
    if (threads.length > 0) targetId = threads[0].id;
  }

  if (!targetId) return c.json({ messages: [], threadId: "" });

  if (threadId) {
    const thread = await memory.getThreadById({ threadId: targetId });
    if (!thread || thread.resourceId !== uid) {
      if (cfg.isDebug) console.log(`[/api/chat/history] forbidden: threadId=${targetId}, uid=${uid}, thread.resourceId=${thread?.resourceId}`);
      return c.json({ error: "forbidden" }, 403);
    }
  }

  const { messages: msgs } = await memory.recall({ threadId: targetId });

  const dsIndex: Record<string, number> = {};
  const out: {
    id: string;
    role: string;
    content: ContentBlock[];
    createdAt: Date;
  }[] = [];

  for (const m of msgs) {
    const blocks: ContentBlock[] = [];
    for (const p of m.content.parts) {
      if (p.type === "text" && "text" in p && typeof p.text === "string") {
        const cleanedText = p.text.replace(/\[Product in context:.*?\]/gs, "").trim();
        if (cleanedText) {
          blocks.push({ type: "text", text: cleanedText });
        }
      } else if (p.type === "tool-invocation" && "toolInvocation" in p) {
        const inv = (
          p as {
            type: "tool-invocation";
            toolInvocation: { toolName: string; result: unknown };
          }
        ).toolInvocation;
        if (inv.toolName === "search" && Array.isArray(inv.result)) {
          const existingIdx = blocks.findIndex(
            (b) => b.type === "product_list",
          );
          if (existingIdx !== -1) {
            const existingBlock = blocks[existingIdx] as Extract<ContentBlock, { type: "product_list" }>;
            const mergedProducts = [
              ...(existingBlock.products as { id: string }[]),
              ...inv.result,
            ].filter(
              (prod: { id: string }, idx: number, self: unknown[]) =>
                self.findIndex((p) => (p as { id: string }).id === prod.id) === idx,
            );
            blocks[existingIdx] = {
              ...existingBlock,
              type: "product_list",
              products: mergedProducts,
            };
          } else {
            blocks.push({
              type: "product_list",
              products: inv.result,
              source: "search",
            });
          }
        }
      }
    }
    if (Array.isArray(m.content.experimental_attachments)) {
      for (const att of m.content.experimental_attachments as Attachment[]) {
        if (
          typeof att.url === "string" &&
          att.contentType?.startsWith("image/")
        ) {
          blocks.push({ type: "image_url", image_url: { url: att.url } });
        }
      }
    }
    const meta = m.content.metadata;
    if (meta) {
      if (meta["sharedProduct"])
        blocks.push({ type: "shared_product", product: meta["sharedProduct"] });
      const dsId = meta["deepSearchId"];
      if (typeof dsId === "string") {
        const phase = meta["phase"];
        blocks.push({
          type: "deep_search",
          runId: dsId,
          stage:
            phase === "pick"
              ? "pick"
              : phase === "attribute"
                ? "attribute"
                : "similar",
          round: typeof meta["round"] === "number" ? meta["round"] : 0,
          products: Array.isArray(meta["products"])
            ? meta["products"]
            : Array.isArray(meta["recommendations"])
              ? meta["recommendations"]
              : [],
        });
      }
    }
    const msg = {
      id: m.id,
      role: m.role,
      content: blocks,
      createdAt: m.createdAt,
    };

    if (m.role === "assistant") {
      let replaced = false;
      for (const b of blocks) {
        if (b.type === "deep_search") {
          if (dsIndex[b.runId] !== undefined) {
            out[dsIndex[b.runId]] = msg;
            replaced = true;
            break;
          }
          dsIndex[b.runId] = out.length;
          break;
        }
      }
      if (replaced) continue;
    }

    out.push(msg);
  }

  return c.json({ messages: out, threadId: targetId });
});

app.get("/api/chat/threads", authMiddleware(), async (c) => {
  const uid = String(c.get("uid"));
  const { threads } = await memory.listThreads({
    filter: { resourceId: uid },
    orderBy: { field: "updatedAt", direction: "DESC" },
  });
  return c.json(threads);
});

app.delete("/api/chat/threads/:id", authMiddleware(), async (c) => {
  const threadId = c.req.param("id");
  const uid = String(c.get("uid"));
  const thread = await memory.getThreadById({ threadId });
  if (!thread || thread.resourceId !== uid) {
    if (cfg.isDebug) console.log(`[/api/chat/threads/:id] forbidden: threadId=${threadId}, uid=${uid}, thread.resourceId=${thread?.resourceId}`);
    return c.json({ error: "forbidden" }, 403);
  }
  try {
    await memory.deleteThread(threadId);
    return c.json({ success: true });
  } catch (err) {
    console.error(`failed to delete thread ${threadId}:`, err);
    return c.json({ success: false, error: "internal server error" }, 500);
  }
});

app.post(
  "/api/chat",
  authMiddleware(),
  rateLimitMiddleware("chat"),
  async (c) => {
    let body: {
      threadId?: string;
      messages: { role: "user" | "assistant" | "system"; content: ContentBlock[] | string }[];
    };
    try {
      const parsed = chatBodySchema.safeParse(await c.req.json());
      if (!parsed.success) {
        if (cfg.isDebug) console.log("[/api/chat] invalid request body", parsed.error.issues);
        return c.json({ error: parsed.error.issues[0]?.message || "invalid request body" }, 400);
      }
      body = parsed.data;
    } catch {
      if (cfg.isDebug) console.log("[/api/chat] invalid request body");
      return c.json({ error: "invalid request body" }, 400);
    }

    const uid = c.get("uid");
    
    const uidStr = String(uid);
    if (activeChats.has(uidStr)) {
      return c.json({ error: "You already have an active chat generation. Please wait for it to finish." }, 409);
    }
    
    activeChats.add(uidStr);

    try {
      const threadId = body.threadId;
      if (!threadId) {
        activeChats.delete(uidStr);
        if (cfg.isDebug) console.log("[/api/chat] threadId required");
        return c.json({ error: "threadId required" }, 400);
      }

      const thread = await memory.getThreadById({ threadId });
      if (thread && thread.resourceId !== String(uid)) {
        activeChats.delete(uidStr);
        if (cfg.isDebug) console.log(`[/api/chat] forbidden: threadId=${threadId}, uid=${uid}, thread.resourceId=${thread.resourceId}`);
        return c.json({ error: "forbidden" }, 403);
      }

      const lastMsg = body.messages[body.messages.length - 1];
      if (!lastMsg) {
        activeChats.delete(uidStr);
        if (cfg.isDebug) console.log("[/api/chat] no messages provided");
        return c.json({ error: "no messages" }, 400);
      }

      const productId = Array.isArray(lastMsg.content)
        ? (lastMsg.content.find((p) => p.type === "shared_product")?.product as Record<string, unknown>)?.id
        : undefined;

      let sharedProduct: Record<string, unknown> | null = null;
      if (productId) {
        const [row] = await sql`
          SELECT p.id, p.title, p.brand, p.price, p.currency, p.fabric, p.fit,
                 p.gender, p.category, p.caption, p.color, p.images,
                 s.name AS store_name, s.domain AS store_domain
          FROM products p
          LEFT JOIN stores s ON s.id = p.store_id
          WHERE p.id = ${String(productId)} LIMIT 1
        `;
        if (row) {
          sharedProduct = {
            id: row.id,
            title: row.title,
            brand: row.brand,
            price: row.price,
            currency: row.currency,
            fabric: row.fabric,
            fit: row.fit,
            gender: row.gender,
            category: row.category,
            caption: row.caption,
            color: row.color,
            storeName: row.store_name,
            storeDomain: row.store_domain,
            image: (typeof row.images === "string"
              ? parseJSON<string[]>(row.images)
              : (row.images as string[]) || []
            )?.[0],
          };
        }
      }

      const parts: { type: "text"; text: string }[] = [];
      const attachments: Attachment[] = [];

      if (Array.isArray(lastMsg.content)) {
        for (const block of lastMsg.content) {
          if (block.type === "text") {
            parts.push({ type: "text", text: block.text });
          } else if (block.type === "image_url") {
            attachments.push({
              url: block.image_url.url,
              contentType: "image/jpeg",
            });
          }
        }
      } else if (typeof lastMsg.content === "string") {
        parts.push({ type: "text", text: lastMsg.content });
      }

      if (sharedProduct) {
        const brand = (sharedProduct.storeName || sharedProduct.brand || sharedProduct.storeDomain) as string | undefined;
        parts.push({
          type: "text",
          text: `[Product in context: ${sharedProduct.title}${brand ? ` by ${brand}` : ""}${sharedProduct.price ? ` — ${sharedProduct.price}` : ""}${sharedProduct.fabric ? ` — ${sharedProduct.fabric}` : ""}${sharedProduct.category ? ` — ${sharedProduct.category}` : ""}${sharedProduct.caption ? ` — ${sharedProduct.caption}` : ""}]`,
        });
      }

      const uiMessage: UIMessageWithMetadata = {
        id: memory.generateId(),
        role: "user",
        parts,
        content: parts.find((p) => p.type === "text")?.text ?? "",
        ...(attachments.length > 0
          ? { experimental_attachments: attachments }
          : {}),
        ...(sharedProduct ? { metadata: { sharedProduct } } : {}),
      };

      if (!thread) {
        await memory.createThread({
          threadId,
          resourceId: String(uid),
          title:
            (uiMessage.content as string)
              .replace(/\[Product in context:.*?\]/gs, "")
              .trim()
              .slice(0, 60) || "Chat",
          metadata: { hasImage: attachments.length > 0 },
        });
      }

      // Once a thread ever contains an image it's locked to the multimodal
      // model for good, so deepseek never sees a picture it can't handle.
      const hasImage =
        attachments.length > 0 || thread?.metadata?.hasImage === true;

      if (attachments.length > 0 && thread && thread.metadata?.hasImage !== true) {
        await memory.updateThread({
          id: threadId,
          title: thread.title ?? "Chat",
          metadata: { hasImage: true },
        });
      }

      const [user] = await sql`
        SELECT name, gender, currency, age, caption FROM users WHERE id = ${uid} LIMIT 1
      `;

      const ctx = new RequestContext();
      ctx.set("userId", String(uid));
      ctx.set("threadId", threadId);
      ctx.set("userName", user?.name);
      ctx.set("userGender", parseGender(user?.gender));
      ctx.set("userCurrency", user?.currency);
      ctx.set("userAge", user?.age);
      ctx.set("userCaption", user?.caption);
      ctx.set("sharedProduct", sharedProduct);
      ctx.set("hasImage", hasImage);

      const agent = mastra.getAgent("tokioAgent");
      const result = await agent.stream(uiMessage, {
        maxSteps: 10,
        ...(hasImage
          ? {}
          : {
              providerOptions: {
                openrouter: { reasoning: { effort: "medium" } },
              },
            }),
        memory: { resource: String(uid), thread: threadId },
        requestContext: ctx,
        abortSignal: AbortSignal.any([
          c.req.raw.signal,
          AbortSignal.timeout(CHAT_TIMEOUT_MS),
        ]),
        onFinish: async (res) => {
          const usage = res?.usage;
          if (usage && Number(uid) > 0) {
            const totalTokens = usage.totalTokens || 0;
            if (totalTokens > 0) {
              const m = res?.model;
              const modelName = typeof m === "string" ? m : typeof m === "object" && m !== null ? (m as { id?: string; name?: string }).id || (m as { id?: string; name?: string }).name || "unknown" : "unknown";
              try {
                await spendTokens(Number(uid), totalTokens, "chat", modelName);
              } catch (err) {
                console.error("[billing] failed to spend tokens for chat:", err);
              }
            }
          }
        },
      });

      return streamSSE(c, async (stream) => {
        let sentContent = false;
        try {
          for await (const chunk of result.fullStream) {
            if (chunk.type === "text-delta") {
              sentContent = true;
              await stream.writeSSE({
                data: JSON.stringify({
                  choices: [
                    { delta: { type: "text", content: chunk.payload.text } },
                  ],
                }),
              });
            } else if (chunk.type === "tool-result") {
              if (
                chunk.payload.toolName === "search" &&
                Array.isArray(chunk.payload.result) &&
                chunk.payload.result.length === 0
              ) {
                continue;
              }
              sentContent = true;
              await stream.writeSSE({
                data: JSON.stringify({
                  choices: [
                    {
                      delta: {
                        type: "tool_result",
                        tool_name: chunk.payload.toolName,
                        result: chunk.payload.result,
                      },
                    },
                  ],
                }),
              });
            }
          }
          if (!sentContent) {
            await stream.writeSSE({
              data: JSON.stringify({
                choices: [
                  {
                    delta: {
                      type: "text",
                      content:
                        "Nothing matched that right now. Tell me a bit more about the look you're after and I'll try again, or head to Search and browse on your own.",
                    },
                  },
                ],
              }),
            });
          }
          await stream.writeSSE({ data: "[DONE]" });
        } catch (e) {
          if ((e as Error).name !== "AbortError")
            console.error("stream error", e);
        } finally {
          activeChats.delete(uidStr);
        }
      });
    } catch (err) {
      activeChats.delete(uidStr);
      if ((err as Error).name !== "AbortError") {
        console.error("chat failed:", err);
      }
      return c.json({ error: "internal server error" }, 500);
    }
  },
);

app.post(
  "/api/workflow/deep-search",
  authMiddleware(),
  rateLimitMiddleware("deep_search"),
  async (c) => {
    let body: {
      threadId?: string;
      inputData: {
        userPrompt: string;
        currency: "All" | "USD" | "INR";
        gender: string;
        minPrice?: number;
        maxPrice?: number;
      };
    };
    try {
      body = deepSearchBodySchema.parse(await c.req.json());
    } catch {
      if (cfg.isDebug) console.log("[/api/workflow/deep-search] invalid request body");
      return c.json({ error: "invalid request body" }, 400);
    }

    try {
      const resourceId = String(c.get("uid"));
      const threadId = body.threadId;
      if (!threadId) {
        if (cfg.isDebug) console.log("[/api/workflow/deep-search] threadId required");
        return c.json({ error: "threadId required" }, 400);
      }

      const inputData = {
        ...body.inputData,
        gender: parseGender(body.inputData.gender),
        currency: body.inputData.currency,
      };

      const existing = await memory.getThreadById({ threadId });
      if (existing && existing.resourceId !== resourceId) {
        if (cfg.isDebug) console.log(`[/api/workflow/deep-search] forbidden: threadId=${threadId}, resourceId=${resourceId}, existing.resourceId=${existing.resourceId}`);
        return c.json({ error: "forbidden" }, 403);
      }
      if (!existing) {
        await memory.createThread({
          threadId,
          resourceId,
          title: inputData.userPrompt.slice(0, 60),
        });
      }

      const wf = mastra.getWorkflow("dsWorkflow");
      const run = await wf.createRun({ resourceId });
      const result = await runWorkflowWithTimeout(run, run.start({ inputData }));

      await memory.saveMessages({
        messages: [
          {
            id: memory.generateId(),
            role: "user",
            content: {
              format: 2,
              parts: [{ type: "text", text: inputData.userPrompt }],
            },
            createdAt: new Date(),
            threadId,
            resourceId,
          } satisfies MastraDBMessage,
        ],
      });

      if (result.status === "suspended") {
        const disc = (
          result.suspendPayload as {
            discovery: {
              phase: "pick" | "attribute";
              round: number;
              products?: unknown[];
            };
          }
        ).discovery;
        if (disc.phase === "pick") {
          await memory.saveMessages({
            messages: [
              {
                id: memory.generateId(),
                role: "assistant",
                content: {
                  format: 2,
                  parts: [
                    {
                      type: "text",
                      text: `Ooh, I found some great options! ✨ Tap the one that catches your eye, or hit Skip to see more.`,
                    },
                  ],
                  metadata: {
                    products: disc.products ?? [],
                    round: disc.round,
                    phase: "pick",
                    deepSearchId: run.runId,
                  },
                },
                createdAt: new Date(),
                threadId,
                resourceId,
              } satisfies MastraDBMessage,
            ],
          });
        } else {
          await memory.saveMessages({
            messages: [
              {
                id: memory.generateId(),
                role: "assistant",
                content: {
                  format: 2,
                  parts: [
                    {
                      type: "text",
                      text: `Love that one! 😍 What is it about this piece that stands out to you?`,
                    },
                  ],
                  metadata: {
                    round: disc.round,
                    phase: "attribute",
                    deepSearchId: run.runId,
                  },
                },
                createdAt: new Date(),
                threadId,
                resourceId,
              } satisfies MastraDBMessage,
            ],
          });
        }
        return c.json({ ...result, runId: run.runId, threadId });
      }

      const recs =
        result.status === "success"
          ? (result.result as { recommendations: unknown[] }).recommendations
          : [];
      await memory.saveMessages({
        messages: [
          {
            id: memory.generateId(),
            role: "assistant",
            content: {
              format: 2,
              parts: [
                {
                  type: "text",
                  text: `Ta-da! 🎉 I dug up ${recs.length} pieces that I think you'll absolutely love:`,
                },
              ],
              metadata: { recommendations: recs, deepSearchId: run.runId },
            },
            createdAt: new Date(),
            threadId,
            resourceId,
          } satisfies MastraDBMessage,
        ],
      });
      return c.json({ ...result, runId: run.runId, threadId });
    } catch (err) {
      console.error("deep search failed:", err);
      if ((err as Error).message === "workflow timed out") {
        return c.json({ error: "workflow timed out. Please try again." }, 504);
      }
      return c.json({ error: "internal server error" }, 500);
    }
  },
);

app.post("/api/workflow/deep-search/resume", authMiddleware(), async (c) => {
  try {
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
    if (!runId) {
      if (cfg.isDebug) console.log("[/api/workflow/deep-search/resume] runId required");
      return c.json({ error: "runId required" }, 400);
    }
    if (!threadId) {
      if (cfg.isDebug) console.log("[/api/workflow/deep-search/resume] threadId required");
      return c.json({ error: "threadId required" }, 400);
    }

    const validActions = ["select", "skip", "attribute"];
    if (resumeData?.action && !validActions.includes(resumeData.action)) {
      if (cfg.isDebug) console.log(`[/api/workflow/deep-search/resume] invalid action: ${resumeData.action}`);
      return c.json({ error: "invalid action" }, 400);
    }

    const thread = await memory.getThreadById({ threadId });
    if (!thread || thread.resourceId !== resourceId) {
      if (cfg.isDebug) console.log(`[/api/workflow/deep-search/resume] forbidden: threadId=${threadId}, resourceId=${resourceId}, thread.resourceId=${thread?.resourceId}`);
      return c.json({ error: "forbidden" }, 403);
    }

    const wf = mastra.getWorkflow("dsWorkflow");
    const runInfo = await wf.getWorkflowRunById(runId);
    if (!runInfo || String(runInfo.resourceId) !== resourceId) {
      if (cfg.isDebug) console.log(`[/api/workflow/deep-search/resume] forbidden: runId=${runId} not owned by resourceId=${resourceId}, run.resourceId=${runInfo?.resourceId}`);
      return c.json({ error: "forbidden" }, 403);
    }
    const run = await wf.createRun({ runId });
    const result = await runWorkflowWithTimeout(run, run.resume({ resumeData }));

    if (result.status === "success") {
      const recs =
        (result.result as { recommendations?: unknown[] }).recommendations ??
        [];
      await memory.saveMessages({
        messages: [
          {
            id: memory.generateId(),
            role: "assistant",
            content: {
              format: 2,
              parts: [
                {
                  type: "text",
                  text: `I found ${recs.length} similar items for you:`,
                },
              ],
              metadata: { recommendations: recs, deepSearchId: runId },
            },
            createdAt: new Date(),
            threadId,
            resourceId,
          } satisfies MastraDBMessage,
        ],
      });
    } else if (result.status === "suspended") {
      const disc = (
        result.suspendPayload as {
          discovery?: {
            phase: "pick" | "attribute";
            round: number;
            products?: unknown[];
          };
        }
      ).discovery;
      if (disc?.phase === "pick") {
        await memory.saveMessages({
          messages: [
            {
              id: memory.generateId(),
              role: "assistant",
              content: {
                format: 2,
                parts: [
                  {
                    type: "text",
                    text: `Round ${disc.round} of 3: Here are some new options. Pick one or tap Skip.`,
                  },
                ],
                metadata: {
                  products: disc.products ?? [],
                  round: disc.round,
                  phase: "pick",
                  deepSearchId: runId,
                },
              },
              createdAt: new Date(),
              threadId,
              resourceId,
            } satisfies MastraDBMessage,
          ],
        });
      } else if (disc?.phase === "attribute") {
        await memory.saveMessages({
          messages: [
            {
              id: memory.generateId(),
              role: "assistant",
              content: {
                format: 2,
                parts: [
                  {
                    type: "text",
                    text: `What do you like about this product?`,
                  },
                ],
                metadata: {
                  round: disc.round,
                  phase: "attribute",
                  deepSearchId: runId,
                },
              },
              createdAt: new Date(),
              threadId,
              resourceId,
            } satisfies MastraDBMessage,
          ],
        });
      }
    } else {
      await memory.saveMessages({
        messages: [
          {
            id: memory.generateId(),
            role: "assistant",
            content: {
              format: 2,
              parts: [
                {
                  type: "text",
                  text: `Sorry, I couldn't find the perfect match this time.`,
                },
              ],
              metadata: { deepSearchId: runId },
            },
            createdAt: new Date(),
            threadId,
            resourceId,
          } satisfies MastraDBMessage,
        ],
      });
    }

    return c.json({ ...result, runId, threadId });
  } catch (err) {
    console.error("deep search resume failed:", err);
    if ((err as Error).message === "workflow timed out") {
      return c.json({ error: "workflow timed out. Please try again." }, 504);
    }
    return c.json({ error: "internal server error" }, 500);
  }
});

if (process.env.APP_ENV !== "test") {
  serve({ fetch: app.fetch, port: cfg.port }, () => {
    console.log(`listening on :${cfg.port}`);
  });
}

export { app };
