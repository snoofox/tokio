import { describe, it, expect } from "vitest";
import { generateTestToken } from "./setup.js";
import { Hono } from "hono";
import { authMiddleware } from "../src/middleware/auth.js";

describe("Agent API Endpoints", () => {
  const app = new Hono();

  app.get("/", (c) => c.text("OK"));
  app.get("/api/chat/history", authMiddleware(), (c) => c.json({ messages: [] }));
  app.get("/api/chat/threads", authMiddleware(), (c) => c.json({ threads: [] }));
  app.delete("/api/chat/threads/:id", authMiddleware(), (c) => c.json({ success: true }));

  it("GET / should return 200 OK", async () => {
    const res = await app.request("/");
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toBe("OK");
  });

  it("GET /api/chat/history should require authentication", async () => {
    const res = await app.request("/api/chat/history");
    expect(res.status).toBe(401);
  });

  it("GET /api/chat/history should succeed with valid token", async () => {
    const token = await generateTestToken("user-1");
    const res = await app.request("/api/chat/history", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ messages: [] });
  });

  it("GET /api/chat/threads should require authentication", async () => {
    const res = await app.request("/api/chat/threads");
    expect(res.status).toBe(401);
  });

  it("GET /api/chat/threads should succeed with valid token", async () => {
    const token = await generateTestToken("user-1");
    const res = await app.request("/api/chat/threads", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ threads: [] });
  });

  it("DELETE /api/chat/threads/:id should require authentication", async () => {
    const res = await app.request("/api/chat/threads/thread-123", {
      method: "DELETE",
    });
    expect(res.status).toBe(401);
  });

  it("DELETE /api/chat/threads/:id should succeed with valid token", async () => {
    const token = await generateTestToken("user-1");
    const res = await app.request("/api/chat/threads/thread-123", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ success: true });
  });
});
