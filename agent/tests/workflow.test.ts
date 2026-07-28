import { describe, it, expect, vi, beforeEach } from "vitest";
import { dsWorkflow } from "../src/mastra/workflows/ds-workflow.js";
import { sql } from "../src/db/postgres.js";
import { Mastra } from "@mastra/core/mastra";
import { Agent } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";


vi.mock("../src/db/postgres", () => {
  const sql = Object.assign(
    vi.fn((strings: TemplateStringsArray, ...args: any[]) => {
      const q = strings ? strings[0] || "" : "";
      if (q.includes("SELECT id, color, fabric, fit")) {
        return Promise.resolve([{ id: "prod-1", color: "black", fabric: "cotton", fit: "regular" }]);
      }
      if (q.includes("WITH avg_vec AS") || (Array.isArray(strings) && strings.join("").includes("WITH avg_vec AS"))) {
        return Promise.resolve([{ id: "prod-2", title: "Similar Shirt", price: 100, currency: "USD", images: "[]" }]);
      }
      return Promise.resolve([]);
    }),
    {
      begin: vi.fn(),
      json: vi.fn((x: unknown) => JSON.stringify(x)),
    }
  );
  return { sql };
});

vi.mock("../src/mastra/tools/tokio-tools", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/mastra/tools/tokio-tools.js")>();
  return {
    ...actual,
    search: {
      ...actual.search,
      execute: vi.fn().mockResolvedValue([
        { id: "prod-1", title: "Black Shirt", price: 100, currency: "USD" },
      ]),
    },
  };
});

describe("dsWorkflow End-to-End", () => {
  let mockMastra: Mastra;
  let mockAgent: Agent;

  beforeEach(() => {
    vi.clearAllMocks();
    
    mockAgent = new Agent({
      id: "query-extractor",
      name: "query-extractor",
      instructions: "mock",
      model: "mock-model"
    });
    
    // Mock the generate function properly
    vi.spyOn(mockAgent, "generate").mockResolvedValue({
      object: {
        queries: ["test query"],
        minPrice: 10,
        maxPrice: 100,
        gender: "male",
        currency: "USD",
      },
      text: "",
      steps: [],
      finishReason: "stop"
    } as unknown as Awaited<ReturnType<Agent["generate"]>>);

    mockMastra = new Mastra({
      agents: { "query-extractor": mockAgent }
    });
  });

  it("should flow through discovery and deep search if given up (round > 3)", async () => {
    const suspendMock = vi.fn();
    const reqCtx = new RequestContext();
    
    const stepContext = {
      inputData: { userPrompt: "test", currency: "USD", gender: "male" as const },
      suspendData: { round: 4, triedKeywords: ["test"], picks: [] },
      mastra: mockMastra,
      suspend: suspendMock,
      requestContext: reqCtx,
      runId: "run-1",
      stepId: "discovery",
      workflowId: "ds-workflow",
      context: {},
      triggerData: {},
      attempts: 1
    };

    // @ts-expect-error - Intentionally omitting internal workflow engine variables like state, retryCount, etc for unit testing
    const res = await dsWorkflow.steps.discovery.execute(stepContext);
    expect(res.status).toBe("gave_up");

    // Now test deep search step
    const deepSearchContext = {
      inputData: { status: "gave_up", picks: [] },
      mastra: mockMastra,
      requestContext: reqCtx,
      runId: "run-1",
      stepId: "deep-search",
      workflowId: "ds-workflow",
      context: {},
      triggerData: {},
      attempts: 1,
      suspend: suspendMock
    };
    
    // @ts-expect-error - Intentionally omitting internal workflow engine variables like state, retryCount, etc for unit testing
    const deepRes = await dsWorkflow.steps["deep-search"].execute(deepSearchContext);
    expect(deepRes.recommendations).toEqual([]);
  });

  it("should deep search and return products if picks exist", async () => {
    const deepSearchContext = {
      inputData: {
        status: "success",
        picks: [{ productId: "prod-1", attribute: "Color" }],
        minPrice: 0,
        maxPrice: 200,
        userPrompt: "find black shirts"
      },
      mastra: mockMastra,
      requestContext: new RequestContext(),
      runId: "run-1",
      stepId: "deep-search",
      workflowId: "ds-workflow",
      context: {},
      triggerData: {},
      attempts: 1,
      suspend: vi.fn()
    };
    
    // @ts-expect-error - Intentionally omitting internal workflow engine variables like state, retryCount, etc for unit testing
    const deepRes = await dsWorkflow.steps["deep-search"].execute(deepSearchContext);
    expect(deepRes.recommendations).toHaveLength(1);
    expect(deepRes.recommendations[0].title).toBe("Similar Shirt");
  });
});
