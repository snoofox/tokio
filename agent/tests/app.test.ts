import { describe, it, expect, vi } from "vitest";
import { generateTestToken } from "./setup.js";
import { app } from "../src/index.js";

vi.mock("../src/mastra/memory.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/mastra/memory.js")>();
  return {
    ...actual,
    memory: {
      ...actual.memory,
      listThreads: vi.fn().mockResolvedValue({ threads: [] }),
      getThreadById: vi.fn().mockImplementation(async ({ threadId }) => {
        if (threadId === "thread-123") return { resourceId: "123", id: "thread-123" };
        if (threadId === "thread-456") return { resourceId: "456", id: "thread-456" };
        return null;
      }),
      recall: vi.fn().mockResolvedValue({ messages: [] }),
      deleteThread: vi.fn().mockResolvedValue(undefined),
    }
  };
});

vi.mock("../src/db/postgres.js", () => ({
  sql: Object.assign(
    vi.fn().mockResolvedValue([]),
    {
      begin: vi.fn().mockResolvedValue([]),
      json: vi.fn((x) => JSON.stringify(x)),
    }
  ),
}));

vi.mock("../src/middleware/limiter.js", () => ({
  rateLimitMiddleware: vi.fn().mockReturnValue(async (c: any, next: any) => await next()),
  getTokensPerCredit: vi.fn(),
  spendTokens: vi.fn(),
  checkBalance: vi.fn(),
  spendCredits: vi.fn(),
  refundCredits: vi.fn(),
}));

describe("Agent API Endpoints", () => {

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
    const token = await generateTestToken("123");
    const res = await app.request("/api/chat/history", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ messages: [], threadId: "" });
  });

  it("GET /api/chat/threads should require authentication", async () => {
    const res = await app.request("/api/chat/threads");
    expect(res.status).toBe(401);
  });

  it("GET /api/chat/threads should succeed with valid token", async () => {
    const token = await generateTestToken("123");
    const res = await app.request("/api/chat/threads", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual([]);
  });

  it("DELETE /api/chat/threads/:id should require authentication", async () => {
    const res = await app.request("/api/chat/threads/thread-123", {
      method: "DELETE",
    });
    expect(res.status).toBe(401);
  });

  it("DELETE /api/chat/threads/:id should return 403 for unknown thread", async () => {
    const token = await generateTestToken("123");
    const res = await app.request("/api/chat/threads/unknown-thread", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(403);
  });
  
  it("DELETE /api/chat/threads/:id should return 403 if thread belongs to another user", async () => {
    const token = await generateTestToken("123");
    const res = await app.request("/api/chat/threads/thread-456", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(403);
  });

  it("DELETE /api/chat/threads/:id should succeed with valid token", async () => {
    const token = await generateTestToken("123");
    const res = await app.request("/api/chat/threads/thread-123", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ success: true });
  });

  describe("Unhappy Paths - POST /api/chat", () => {
    it("should return 400 if threadId is missing", async () => {
      const token = await generateTestToken("123");
      const res = await app.request("/api/chat", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({ error: "threadId required" });
    });

    it("should return 403 if threadId belongs to another user", async () => {
      const token = await generateTestToken("123");
      const res = await app.request("/api/chat", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: "thread-456", messages: [{ role: "user", content: "hello" }] }),
      });
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body).toEqual({ error: "forbidden" });
    });

    it("should return 400 if no messages are provided", async () => {
      const token = await generateTestToken("123");
      const res = await app.request("/api/chat", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: "thread-123", messages: [] }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({ error: "no messages" });
    });
  });

  describe("Unhappy Paths - POST /api/workflow/deep-search", () => {
    it("should return 400 if threadId is missing", async () => {
      const token = await generateTestToken("123");
      const res = await app.request("/api/workflow/deep-search", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ inputData: { userPrompt: "test", currency: "USD", gender: "male" } }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({ error: "threadId required" });
    });

    it("should return 403 if thread belongs to another user", async () => {
      const token = await generateTestToken("123");
      const res = await app.request("/api/workflow/deep-search", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: "thread-456", inputData: { userPrompt: "test", currency: "USD", gender: "male" } }),
      });
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body).toEqual({ error: "forbidden" });
    });
  });
  
  describe("Unhappy Paths - POST /api/workflow/deep-search/resume", () => {
    it("should return 400 if runId is missing", async () => {
      const token = await generateTestToken("123");
      const res = await app.request("/api/workflow/deep-search/resume", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: "thread-123", resumeData: { action: "skip" } }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({ error: "runId required" });
    });

    it("should return 400 if action is invalid", async () => {
      const token = await generateTestToken("123");
      const res = await app.request("/api/workflow/deep-search/resume", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ runId: "run-1", threadId: "thread-123", resumeData: { action: "invalid_action" } }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({ error: "invalid action" });
    });
  });
});
