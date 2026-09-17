import React from "react";
import { render, screen, fireEvent, waitFor } from "@/__tests__/test-utils";
import { TryOnCard, TryOnStatus } from "@/components/chat/tryon-sheet";
import { TryOnBlock } from "@/types/chat";
import { widgetRegistry } from "@/components/chat/registry";
import "@/components/chat/tryon-sheet";

jest.mock("@/hooks/use-layout", () => ({
  useLayout: () => ({ isDesktop: false, width: 375 }),
}));

jest.mock("expo-linear-gradient", () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => <>{children}</>,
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

  it("asks for a photo upload first", async () => {
    const status: TryOnStatus = { kind: "ask-photo", photo: null };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByTestId("tryon-photo-btn")).toBeTruthy();
    expect(screen.getByText("Upload photo")).toBeTruthy();
  });

  it("enables generate once a photo is picked", async () => {
    const status: TryOnStatus = { kind: "ask-photo", photo: "file:///me.jpg" };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByText("Change photo")).toBeTruthy();
    fireEvent.press(screen.getByTestId("tryon-generate-btn"));
    expect(base.onGenerate).toHaveBeenCalled();
  });

  it("picks photo on button press", async () => {
    const status: TryOnStatus = { kind: "ask-photo", photo: null };
    await render(<TryOnCard block={block} status={status} {...base} />);
    fireEvent.press(screen.getByTestId("tryon-photo-btn"));
    expect(base.onPickPhoto).toHaveBeenCalled();
  });

  it("shows generating steps while pending", async () => {
    const status: TryOnStatus = { kind: "generating", step: 1 };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByText("Fitting the garment")).toBeTruthy();
    expect(screen.getByText("Blending light and fabric")).toBeTruthy();
  });

  it("shows result with fullscreen affordance", async () => {
    const status: TryOnStatus = { kind: "done", image: "https://example.com/out.png" };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByTestId("tryon-result-image")).toBeTruthy();
    fireEvent.press(screen.getByTestId("tryon-result-image"));
    expect(base.onExpand).toHaveBeenCalledWith("https://example.com/out.png");
  });

  it("shows retry on error", async () => {
    const status: TryOnStatus = { kind: "error", message: "boom" };
    await render(<TryOnCard block={block} status={status} {...base} />);
    expect(screen.getByText("boom")).toBeTruthy();
    fireEvent.press(screen.getByTestId("tryon-retry-btn"));
    expect(base.onRetry).toHaveBeenCalled();
  });

  it("re-renders done state via animation without crashing", async () => {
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
