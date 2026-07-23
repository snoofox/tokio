import { render, waitFor } from "@/__tests__/test-utils";
import "@/components/chat/ds-widget";
import { widgetRegistry, workflowRegistry } from "@/components/chat/registry";

jest.mock("@/hooks/use-layout", () => ({
  useLayout: () => ({ isDesktop: false, width: 375 }),
}));

jest.mock("@/libs/http", () => ({
  post: jest.fn(),
}));

jest.mock("@/libs/toast", () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

describe("ds-widget", () => {
  it("registers deep_search and product_list widgets", () => {
    expect(widgetRegistry.get("deep_search")).toBeDefined();
    expect(widgetRegistry.get("product_list")).toBeDefined();
    expect(workflowRegistry.get("deep_search")).toBeDefined();
  });

  it("renders renderBubble for deep_search", async () => {
    const dsWidget = widgetRegistry.get("deep_search");
    const mockCtx = {
      block: { type: "deep_search", products: [] },
      message: { id: "msg-1" },
      onOpen: jest.fn(),
    } as never;

    const { getByText } = await render(dsWidget!.renderBubble(mockCtx) as React.ReactElement);
    expect(getByText("Deep Search Results")).toBeTruthy();
  });

  it("renders renderModal for deep_search", async () => {
    const dsWidget = widgetRegistry.get("deep_search");
    const mockCtx = {
      isActive: true,
      block: {
        type: "deep_search",
        stage: "pick",
        products: [{ id: 1, title: "Product 1", price: 10, currency: "USD" }],
      },
      message: { id: "msg-1" },
      onOpen: jest.fn(),
      onClose: jest.fn(),
    } as never;

    const { getByText } = await render(dsWidget!.renderModal!(mockCtx) as React.ReactElement);
    await waitFor(() => {
      expect(getByText("Pick a product")).toBeTruthy();
    });
  });
});
