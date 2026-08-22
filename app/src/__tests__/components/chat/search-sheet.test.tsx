import React from "react";
import { render, screen, fireEvent } from "@/__tests__/test-utils";
import { widgetRegistry, WidgetContext } from "@/components/chat/registry";
import "@/components/chat/search-sheet";
import { router } from "expo-router";

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
  },
}));

jest.mock("@/hooks/use-layout", () => ({
  useLayout: () => ({ isDesktop: false, width: 375 }),
}));

describe("search-sheet widget", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("is registered with type product_list", () => {
    const widget = widgetRegistry.get("product_list");
    expect(widget).toBeDefined();
    expect(widget?.type).toEqual("product_list");
  });

  it("renders bubble artifact correctly", async () => {
    const widget = widgetRegistry.get("product_list")!;
    const mockCtx: WidgetContext = {
      threadId: "t1",
      block: {
        type: "product_list",
        products: [
          { id: 1, title: "Product 1", brand: "Brand A", price: 10, currency: "USD", url: "" },
        ],
        source: "search",
      },
      message: { id: "m1", role: "assistant", content: [] },
      isActive: false,
      onOpen: jest.fn(),
      onClose: jest.fn(),
    };

    const { getByText } = await render(<>{widget.renderBubble(mockCtx)}</>);
    expect(getByText("Search Results")).toBeTruthy();
    expect(getByText("1 product • Tap to view products")).toBeTruthy();
  });

  it("renders empty search modal state", async () => {
    const widget = widgetRegistry.get("product_list")!;
    const mockCtx: WidgetContext = {
      threadId: "t1",
      block: {
        type: "product_list",
        products: [],
        source: "search",
      },
      message: { id: "m1", role: "assistant", content: [] },
      isActive: true,
      onOpen: jest.fn(),
      onClose: jest.fn(),
    };

    const { getByText } = await render(<>{widget.renderModal?.(mockCtx)}</>);
    expect(getByText("No results found")).toBeTruthy();
  });

  it("renders search modal with products and handles selection", async () => {
    const widget = widgetRegistry.get("product_list")!;
    const mockOnClose = jest.fn();
    const mockCtx: WidgetContext = {
      threadId: "t1",
      block: {
        type: "product_list",
        products: [
          {
            id: 101,
            title: "Denim Jacket",
            brand: "tokio",
            price: 120,
            currency: "USD",
            url: "https://example.com/item",
          },
        ],
        source: "search",
      },
      message: { id: "m1", role: "assistant", content: [] },
      isActive: true,
      onOpen: jest.fn(),
      onClose: mockOnClose,
    };

    const { getByText } = await render(<>{widget.renderModal?.(mockCtx)}</>);
    expect(getByText("Denim Jacket")).toBeTruthy();
    expect(getByText("tokio")).toBeTruthy();

    fireEvent.press(getByText("Denim Jacket"));
    expect(mockOnClose).toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith("/product/101");
  });

  it("highlights the suggested product with a border", async () => {
    const widget = widgetRegistry.get("product_list")!;
    const mockCtx: WidgetContext = {
      threadId: "t1",
      block: {
        type: "product_list",
        products: [
          {
            id: 202,
            title: "Silk Shirt",
            brand: "tokio",
            price: 80,
            currency: "USD",
            url: "",
          },
        ],
        source: "search",
      },
      message: { id: "m1", role: "assistant", content: [] },
      isActive: true,
      highlightId: "202",
      onOpen: jest.fn(),
      onClose: jest.fn(),
    };

    await render(<>{widget.renderModal?.(mockCtx)}</>);

    // The title lives deep inside the card; climb to the card root that carries
    // the highlight border.
    let node: any = screen.getByText("Silk Shirt");
    while (node && node.props.style?.borderWidth !== 2) {
      node = node.parent;
    }
    expect(node).toBeTruthy();
  });
});
