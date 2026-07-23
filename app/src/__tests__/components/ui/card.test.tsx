import React from "react";
import { render, screen, fireEvent } from "../../test-utils";
import { ProductCard } from "../../../components/ui/card";

jest.mock("../../../utils/symbol", () => {
  return {
    __esModule: true,
    default: (currency: string) => (currency === "USD" ? "$" : currency),
  };
});

describe("ProductCard", () => {
  it("renders title and price correctly", async () => {
    await render(<ProductCard id="1" title="Test Product" price={99.99} currency="USD" />);

    expect(screen.getByText("Test Product")).toBeTruthy();
    expect(screen.getByText("$ 99.99")).toBeTruthy();
  });

  it("renders brand if provided", async () => {
    await render(
      <ProductCard id="1" title="Test Product" price={99.99} currency="USD" brand="Nike" />,
    );

    expect(screen.getByText("Nike")).toBeTruthy();
  });

  it("handles onPress", async () => {
    const onPressMock = jest.fn();
    await render(
      <ProductCard
        id="1"
        title="Clickable Product"
        price={99.99}
        currency="USD"
        onPress={onPressMock}
      />,
    );

    const card = screen.getByText("Clickable Product");
    fireEvent.press(card);
    expect(onPressMock).toHaveBeenCalled();
  });
});
