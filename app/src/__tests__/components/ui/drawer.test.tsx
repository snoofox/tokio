import React from "react";
import { Text } from "react-native";
import { render, fireEvent } from "@/__tests__/test-utils";
import { Drawer } from "@/components/ui/drawer";

describe("Drawer", () => {
  it("renders children when visible is true", async () => {
    const { getByText } = await render(
      <Drawer visible={true} onClose={jest.fn()}>
        <Text>Drawer Content</Text>
      </Drawer>,
    );

    expect(getByText("Drawer Content")).toBeTruthy();
  });

  it("does not render children when visible is false", async () => {
    const { queryByText } = await render(
      <Drawer visible={false} onClose={jest.fn()}>
        <Text>Drawer Content</Text>
      </Drawer>,
    );

    expect(queryByText("Drawer Content")).toBeNull();
  });

  it("renders title and close button when visible", async () => {
    const mockOnClose = jest.fn();
    const { getByText, getByTestId } = await render(
      <Drawer visible={true} title="Test Drawer" onClose={mockOnClose}>
        <Text>Content</Text>
      </Drawer>,
    );

    expect(getByText("Test Drawer")).toBeTruthy();

    const closeIcon = getByTestId("close-button");
    fireEvent.press(closeIcon);
    expect(mockOnClose).toHaveBeenCalled();
  });
});
