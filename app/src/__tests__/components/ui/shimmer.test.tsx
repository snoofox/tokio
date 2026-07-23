import React from "react";
import { render } from "@/__tests__/test-utils";
import { Shimmer } from "@/components/ui/shimmer";

jest.mock("expo-linear-gradient", () => ({
  LinearGradient: "LinearGradient",
}));

describe("Shimmer", () => {
  it("renders without crashing", async () => {
    const { getByTestId } = await render(<Shimmer />);
    expect(getByTestId("shimmer-view")).toBeTruthy();
  });

  it("renders with custom width and height", async () => {
    const { getByTestId } = await render(<Shimmer width={100} height={50} borderRadius={10} />);
    expect(getByTestId("shimmer-view")).toBeTruthy();
  });
});
