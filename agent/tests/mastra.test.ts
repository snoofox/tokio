import { describe, it, expect } from "vitest";
import { tokioAgent } from "../src/mastra/agents/tokio-agent.js";
import { queryExtractorAgent, dsWorkflow } from "../src/mastra/workflows/ds-workflow.js";
import { RequestContext } from "@mastra/core/request-context";

describe("Mastra Integration - Agents & Workflows", () => {
  it("should initialize agents and workflows with valid IDs", () => {
    expect(tokioAgent.id).toBe("tokio-agent");
    expect(tokioAgent.name).toBe("Tokio Agent");
    expect(queryExtractorAgent.id).toBe("query-extractor");
    expect(queryExtractorAgent.name).toBe("Query Extractor");
    expect(dsWorkflow.id).toBe("ds-workflow");
  });

  it("should generate dynamic system instructions from requestContext", async () => {
    const context = new RequestContext();
    context.set("userId", "user-101");
    context.set("userName", "Jordan");
    context.set("userAge", 26);
    context.set("userGender", "male");
    context.set("userCurrency", "USD");
    context.set("userCaption", "loves minimalist aesthetic");
    context.set("sharedProduct", JSON.stringify({
      title: "Black Denim Jacket",
      brand: "MinimalBrand",
      price: 120,
      category: "Outerwear",
      fabric: "Denim",
    }));

    if (typeof tokioAgent.getInstructions === "function") {
      const prompt = await tokioAgent.getInstructions({ requestContext: context });
      expect(prompt).toContain("You are Tokio, a personal fashion stylist.");
      expect(prompt).toContain("Name: Jordan");
      expect(prompt).toContain("User ID: user-101");
      expect(prompt).toContain("Gender: male");
      expect(prompt).toContain("Currency: USD");
      expect(prompt).toContain("Black Denim Jacket");
      expect(prompt).toContain("MinimalBrand");
    }
  });

  it("should handle empty requestContext gracefully", async () => {
    const context = new RequestContext();
    if (typeof tokioAgent.getInstructions === "function") {
      const prompt = await tokioAgent.getInstructions({ requestContext: context });
      expect(prompt).toContain("You are Tokio, a personal fashion stylist.");
      expect(prompt).not.toContain("CURRENT PRODUCT:");
    }
  });

  it("should handle sharedProduct as an object", async () => {
    const context = new RequestContext();
    context.set("userName", "Alice");
    context.set("sharedProduct", {
      title: "White Sneakers",
      storeName: "SneakerStore",
      price: 90,
      caption: "Clean white shoes",
    });

    if (typeof tokioAgent.getInstructions === "function") {
      const prompt = await tokioAgent.getInstructions({ requestContext: context });
      expect(prompt).toContain("White Sneakers by SneakerStore");
      expect(prompt).toContain("Caption: Clean white shoes");
    }
  });

  it("should handle sharedProduct with invalid JSON gracefully", async () => {
    const context = new RequestContext();
    context.set("sharedProduct", "{ invalid json");

    if (typeof tokioAgent.getInstructions === "function") {
      const prompt = await tokioAgent.getInstructions({ requestContext: context });
      expect(prompt).not.toContain("CURRENT PRODUCT:");
    }
  });

  it("should handle sharedProduct without title gracefully", async () => {
    const context = new RequestContext();
    context.set("sharedProduct", { price: 50 });

    if (typeof tokioAgent.getInstructions === "function") {
      const prompt = await tokioAgent.getInstructions({ requestContext: context });
      expect(prompt).not.toContain("CURRENT PRODUCT:");
    }
  });
});
