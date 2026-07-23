import React from "react";
import { render, fireEvent } from "@/__tests__/test-utils";
import { Sidebar } from "@/components/ui/sidebar";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
  },
  usePathname: () => "/",
}));

describe("Sidebar", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders correctly", async () => {
    const { getByText } = await render(<Sidebar />);
    expect(getByText("Home")).toBeTruthy();
    expect(getByText("Search")).toBeTruthy();
    expect(getByText("Profile")).toBeTruthy();
  });

  it("navigates on item press", async () => {
    const { getByText } = await render(<Sidebar />);

    fireEvent.press(getByText("Search"));
    expect(mockPush).toHaveBeenCalledWith("/search");
  });
});
