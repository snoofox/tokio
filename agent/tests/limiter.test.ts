import { describe, it, expect } from "vitest";
import { Hono } from "hono";
import { rateLimitMiddleware, getTokensPerCredit, spendTokens } from "../src/middleware/limiter.js";

describe("rateLimitMiddleware", () => {
  const app = new Hono<{ Variables: { uid?: unknown } }>();
  app.use("/test/*", rateLimitMiddleware("chat"));
  app.get("/test/action", (c) => c.json({ ok: true }));

  it("should return 401 if uid is missing in context", async () => {
    const res = await app.request("/test/action");
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "unauthorized" });
  });

  it("should return 401 if uid is non-numeric or <= 0", async () => {
    const appInvalid = new Hono<{ Variables: { uid?: unknown } }>();
    appInvalid.use("/test/*", (c, next) => {
      c.set("uid", "invalid-uid");
      return next();
    });
    appInvalid.use("/test/*", rateLimitMiddleware("chat"));
    appInvalid.get("/test/action", (c) => c.json({ ok: true }));

    const res = await appInvalid.request("/test/action");
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "unauthorized" });
  });
});

describe("spendTokens", () => {
  it("should return true immediately if tokens <= 0", async () => {
    const result0 = await spendTokens(1, 0, "chat");
    expect(result0).toBe(true);

    const resultNeg = await spendTokens(1, -100, "chat");
    expect(resultNeg).toBe(true);
  });
});
