import React from "react";
import { Text } from "react-native";
import { render, fireEvent } from "@/__tests__/test-utils";
import { ScreenHeader } from "@/components/ui/header";
import { useRouter } from "expo-router";
import { useLayout } from "@/hooks/use-layout";

jest.mock("@/hooks/use-layout", () => ({
  useLayout: jest.fn(() => ({ isDesktop: false })),
}));

jest.mock("expo-router", () => ({
  useRouter: jest.fn(() => ({
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: jest.fn(() => true),
  })),
}));

describe("ScreenHeader", () => {
  const mockBack = jest.fn();
  const mockReplace = jest.fn();
  const mockCanGoBack = jest.fn(() => true);

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue({
      back: mockBack,
      replace: mockReplace,
      canGoBack: mockCanGoBack,
    });
    (useLayout as jest.Mock).mockReturnValue({ isDesktop: false });
  });

  it("renders title and subtitle correctly", async () => {
    const { getByText } = await render(
      <ScreenHeader title="Test Title" subtitle="Test Subtitle" />,
    );

    expect(getByText("Test Title")).toBeTruthy();
    expect(getByText("Test Subtitle")).toBeTruthy();
  });

  it("renders right element", async () => {
    const { getByText } = await render(<ScreenHeader rightElement={<Text>Right Element</Text>} />);

    expect(getByText("Right Element")).toBeTruthy();
  });

  it("handles back button press when canGoBack is true", async () => {
    mockCanGoBack.mockReturnValue(true);
    const { getByTestId } = await render(<ScreenHeader showBackButton={true} />);

    const icon = getByTestId("back-button");
    expect(icon).toBeTruthy();

    fireEvent.press(icon);
    expect(mockBack).toHaveBeenCalled();
  });

  it("handles back button press when canGoBack is false", async () => {
    mockCanGoBack.mockReturnValue(false);
    const { getByTestId } = await render(<ScreenHeader showBackButton={true} />);

    const icon = getByTestId("back-button");
    fireEvent.press(icon);
    expect(mockReplace).toHaveBeenCalledWith("/home");
  });

  it("does not render back button on desktop", async () => {
    (useLayout as jest.Mock).mockReturnValue({ isDesktop: true });
    const { queryByTestId } = await render(<ScreenHeader showBackButton={true} />);

    const icon = queryByTestId("back-button");
    expect(icon).toBeNull();
  });
});
