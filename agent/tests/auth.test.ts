import { describe, it, expect } from "vitest";
import { Hono } from "hono";
import { authMiddleware } from "../src/middleware/auth.js";
import { generateTestToken } from "./setup.js";
import { sign } from "hono/jwt";

describe("authMiddleware", () => {
  const app = new Hono<{ Variables: { uid: string } }>();
  app.use("/protected/*", authMiddleware());
  app.get("/protected/me", (c) => {
    const uid = c.get("uid");
    return c.json({ uid });
  });

  it("should return 401 if Authorization header is missing", async () => {
    const res = await app.request("/protected/me");
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "missing token" });
  });

  it("should return 401 if Bearer token is empty or malformed", async () => {
    const res = await app.request("/protected/me", {
      headers: { Authorization: "Bearer" },
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "unauthorized" });
  });

  it("should return 401 if token signature is invalid", async () => {
    const invalidToken = await sign({ uid: "user-1" }, "wrong-secret", "HS256");
    const res = await app.request("/protected/me", {
      headers: { Authorization: `Bearer ${invalidToken}` },
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "unauthorized" });
  });

  it("should return 401 if token lacks uid claim", async () => {
    const tokenNoUid = await sign({ role: "admin" }, process.env.JWT_SECRET!, "HS256");
    const res = await app.request("/protected/me", {
      headers: { Authorization: `Bearer ${tokenNoUid}` },
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "unauthorized" });
  });

  it("should authorize request with valid JWT and pass uid to context", async () => {
    const validToken = await generateTestToken("user-456");
    const res = await app.request("/protected/me", {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ uid: "user-456" });
  });
});
