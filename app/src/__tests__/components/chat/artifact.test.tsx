import React from "react";
import { render, fireEvent } from "@/__tests__/test-utils";
import { Artifact } from "@/components/chat/artifact";

jest.mock("@/hooks/use-layout", () => ({
  useLayout: () => ({ isDesktop: false }),
}));

describe("Artifact", () => {
  it("renders default title and subtitle", async () => {
    const { getByText } = await render(<Artifact onOpen={jest.fn()} />);
    expect(getByText("Search Results")).toBeTruthy();
    expect(getByText("0 products • Tap to view products")).toBeTruthy();
  });

  it("calls onOpen when pressed", async () => {
    const mockOnOpen = jest.fn();
    const { getByText } = await render(<Artifact onOpen={mockOnOpen} title="My Artifact" />);
    fireEvent.press(getByText("My Artifact"));
    expect(mockOnOpen).toHaveBeenCalled();
  });

  it("renders products correctly", async () => {
    const products = [
      { id: 1, title: "Product 1" },
      { id: 2, title: "Product 2" },
    ] as never[];
    const { getByText } = await render(<Artifact onOpen={jest.fn()} products={products} />);
    expect(getByText("2 products • Tap to view products")).toBeTruthy();
  });
});
