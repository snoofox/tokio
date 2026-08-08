import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { search, wardrobe, alert } from "../src/mastra/tools/tokio-tools.js";
import { sql } from "../src/db/postgres.js";
import { RequestContext } from "@mastra/core/request-context";
import type { ToolExecutionContext } from "@mastra/core/tools";

vi.mock("../src/db/postgres", () => ({
  sql: Object.assign(
    vi.fn().mockRejectedValue(new Error("Mock DB Error")),
    {
      begin: vi.fn().mockRejectedValue(new Error("Mock DB Error")),
    }
  ),
}));

describe("Mastra Tools", () => {
  it("should have correct id and schemas", () => {
    expect(search.id).toBe("search");
    expect(wardrobe.id).toBe("getWardrobe");
    expect(alert.id).toBe("createPriceAlert");
  });

  it("should format model output removing image arrays if toModelOutput is defined", () => {
    if (search.toModelOutput) {
      const mockOutput = [
        {
          id: "prod-1",
          url: "https://example.com/1",
          title: "Black Jacket",
          brand: "BrandA",
          price: 100,
          currency: "USD",
          images: ["https://example.com/img1.jpg"],
        },
      ];

      const result = search.toModelOutput(mockOutput);
      expect(result).toEqual({
        type: "json",
        value: [
          {
            id: "prod-1",
            url: "https://example.com/1",
            title: "Black Jacket",
            brand: "BrandA",
            price: 100,
            currency: "USD",
          },
        ],
      });
    }
  });

  it("should handle execution under missing context or unconfigured environment gracefully", async () => {
    delete process.env.EMBED_SERVICE_URL;
    const reqCtx = new RequestContext();
    const noopObserve: ToolExecutionContext<unknown, unknown>["observe"] = {
      log: () => {},
      span: async (_name, fn) => fn(),
    };
    const toolOpts = { requestContext: reqCtx, observe: noopObserve };

    if (search.execute) {
      const searchRes = await search.execute(
        { keyword: "black hoodie" },
        toolOpts
      );
      expect(searchRes).toEqual([]);
    }

    if (wardrobe.execute) {
      const wardrobeRes = await wardrobe.execute(
        { category: "Tops" },
        toolOpts
      );
      expect(wardrobeRes).toEqual([]);
    }

    if (alert.execute) {
      const alertRes = await alert.execute(
        { productId: "prod-123", targetPrice: 50 },
        toolOpts
      );
      expect(alertRes).toEqual({ message: "unauthorized", success: false });
    }
  });
});

describe("Mastra Tools Execution (Mocked)", () => {
  const reqCtx = new RequestContext();
  reqCtx.set("userId", "123");
  const toolOpts = { requestContext: reqCtx, observe: { log: () => {}, span: async (name: string, fn: any) => fn() } };

  beforeEach(() => {
    process.env.EMBED_SERVICE_URL = "http://localhost:1234";
  });

  afterEach(() => {
    delete process.env.EMBED_SERVICE_URL;
  });

  it("search: should handle fetch failure gracefully", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    if (search.execute) {
      const res = await search.execute({ keyword: "test" }, toolOpts);
      expect(res).toEqual([]);
    }
  });

  it("search: should handle fetch empty vector", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ text: null }) });
    if (search.execute) {
      const res = await search.execute({ keyword: "test" }, toolOpts);
      expect(res).toEqual([]);
    }
  });

  it("wardrobe: should fail gracefully on DB error", async () => {
    if (wardrobe.execute) {
      const res = wardrobe.execute({ category: "Tops" }, toolOpts);
      await expect(res).rejects.toThrow("Database error: Could not fetch wardrobe items");
    }
  });

  it("alert: should fail gracefully on DB error", async () => {
    if (alert.execute) {
      const res = alert.execute({ productId: "prod-123", targetPrice: 50 }, toolOpts);
      await expect(res).rejects.toThrow("Database error: Could not create price alert");
    }
  });

  it("alert: returns helpful message on foreign key violation instead of throwing", async () => {
    (sql.begin as ReturnType<typeof vi.fn>).mockRejectedValueOnce({ code: "23503" });
    if (alert.execute) {
      const res = (await alert.execute(
        { productId: "Double Loop Bangle - Gold by Nicobar", targetPrice: 50 },
        toolOpts,
      )) as { message: string; success: boolean };
      expect(res.success).toBe(false);
      expect(res.message).toContain("No product found with id");
    }
  });
});
