import { describe, it, expect, vi } from "vitest";
import { Hono } from "hono";
import { rateLimitMiddleware, getTokensPerCredit, spendTokens, checkBalance, spendCredits, refundCredits } from "../src/middleware/limiter.js";
import { sql } from "../src/db/postgres.js";

vi.mock("../src/db/postgres", () => ({
  sql: Object.assign(
    vi.fn(),
    {
      begin: vi.fn(async (cb) => {
        const tx = vi.fn();
        return cb(tx);
      }),
      json: vi.fn(x => JSON.stringify(x)),
    }
  ),
}));

describe("rateLimitMiddleware", () => {
  it("should return 401 if uid is missing in context", async () => {
    const app = new Hono<{ Variables: { uid?: unknown } }>();
    app.use("/test/*", rateLimitMiddleware("chat"));
    app.get("/test/action", (c) => c.json({ ok: true }));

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
  });
});

describe("limiter utility functions", () => {
  it("spendTokens should return true immediately if tokens <= 0", async () => {
    expect(await spendTokens(1, 0, "chat")).toBe(true);
    expect(await spendTokens(1, -100, "chat")).toBe(true);
  });

  it("getTokensPerCredit should parse model_rates correctly", async () => {
    (sql as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce([{ value: '{"default": 10}' }]);
    const rate = await getTokensPerCredit();
    expect(rate).toBe(10);
  });

  it("getTokensPerCredit should throw if not configured", async () => {
    (sql as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce([]);
    await expect(getTokensPerCredit()).rejects.toThrow("Billing rate for model not configured");
  });

  it("checkBalance should return false if feature or wallet not found", async () => {
    (sql as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce([]); // Feature missing
    expect(await checkBalance(1, "chat")).toBe(false);

    (sql as unknown as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce([{ id: 1 }]) // Feature exists
      .mockResolvedValueOnce([]); // Wallet missing
    expect(await checkBalance(1, "chat")).toBe(false);
  });

  it("spendCredits should return false if feature or wallet missing", async () => {
    (sql.begin as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async (cb: (tx: unknown) => unknown) => {
      const tx = vi.fn().mockResolvedValueOnce([]); // Feature missing
      return cb(tx);
    });
    expect(await spendCredits(1, "chat")).toBe(false);
  });

  it("refundCredits should return false if feature missing", async () => {
    (sql.begin as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async (cb: (tx: unknown) => unknown) => {
      const tx = vi.fn().mockResolvedValueOnce([]); // Feature missing
      return cb(tx);
    });
    expect(await refundCredits(1, "chat")).toBe(false);
  });
});
