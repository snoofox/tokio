import React from "react";
import { render, screen, fireEvent, waitFor } from "@/__tests__/test-utils";
import { TryOnCard, TryOnStatus } from "@/components/chat/tryon-sheet";
import { TryOnBlock } from "@/types/chat";
import { widgetRegistry } from "@/components/chat/registry";
import "@/components/chat/tryon-sheet";

jest.mock("@/hooks/use-layout", () => ({
  useLayout: () => ({ isDesktop: false, width: 375 }),
}));

const block: TryOnBlock = {
  type: "try_on",
  productId: "p1",
  title: "Cotton Shirt",
  brand: "tokio",
  price: 49,
  currency: "USD",
  garmentImage: "https://example.com/shirt.jpg",
};

const base = {
  onPickPhoto: jest.fn(),
  onGenerate: jest.fn(),
  onRetry: jest.fn(),
  onExpand: jest.fn(),
};

describe("try_on widget", () => {
  beforeEach(() => jest.clearAllMocks());

  it("is registered with type try_on", () => {
    expect(widgetRegistry.get("try_on")?.type).toEqual("try_on");
  });

  it("shows an upload tile when no photo", async () => {
    const status: TryOnStatus = { kind: "ask-photo", photo: null };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByTestId("tryon-photo-btn")).toBeTruthy();
    expect(screen.getByText("Upload your photo")).toBeTruthy();
  });

  it("shows change pill and generate once a photo is picked", async () => {
    const status: TryOnStatus = { kind: "ask-photo", photo: "file:///me.jpg" };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByText("Change")).toBeTruthy();
    fireEvent.press(screen.getByTestId("tryon-generate-btn"));
    expect(base.onGenerate).toHaveBeenCalled();
  });

  it("shows a subtle loader while pending", async () => {
    const status: TryOnStatus = { kind: "generating" };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByText("Creating your look…")).toBeTruthy();
  });

  it("shows result with expand affordance", async () => {
    const status: TryOnStatus = { kind: "done", image: "https://example.com/out.png" };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByTestId("tryon-result-image")).toBeTruthy();
    fireEvent.press(screen.getByTestId("tryon-result-image"));
    expect(base.onExpand).toHaveBeenCalledWith("https://example.com/out.png");
  });

  it("shows the backend reason inline with retry", async () => {
    const status: TryOnStatus = {
      kind: "error",
      message: "Couldn't find a person in that photo.",
      photo: "file:///me.jpg",
    };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByText("Couldn't find a person in that photo.")).toBeTruthy();
    fireEvent.press(screen.getByTestId("tryon-retry-btn"));
    expect(base.onRetry).toHaveBeenCalled();
  });

  it("re-renders done state without crashing", async () => {
    const { rerender } = await render(
      <TryOnCard block={block} status={{ kind: "ask-photo", photo: null }} {...base} />,
    );
    await waitFor(() => expect(screen.getByTestId("tryon-photo-btn")).toBeTruthy());
    rerender(
      <TryOnCard
        block={block}
        status={{ kind: "done", image: "https://example.com/out.png" }}
        {...base}
      />,
    );
    await waitFor(() => expect(screen.getByTestId("tryon-result-image")).toBeTruthy());
  });
});
