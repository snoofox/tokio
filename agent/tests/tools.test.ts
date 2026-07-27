import { describe, it, expect } from "vitest";
import { search, like, wardrobe, alert } from "../src/mastra/tools/tokio-tools.js";
import { RequestContext } from "@mastra/core/request-context";
import type { ToolExecutionContext } from "@mastra/core/tools";

describe("Mastra Tools", () => {
  it("should have correct id and schemas", () => {
    expect(search.id).toBe("search");
    expect(like.id).toBe("likeProduct");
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

    if (like.execute) {
      const likeRes = await like.execute(
        { productId: "prod-123" },
        toolOpts
      );
      expect(likeRes).toEqual({ message: "unauthorized", success: false });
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
