import React from "react";
import { Text } from "react-native";
import { render, fireEvent, waitFor } from "@/__tests__/test-utils";
import { DropdownMenu } from "@/components/ui/dropdown-menu";

describe("DropdownMenu", () => {
  it("renders trigger initially", async () => {
    const { getByText } = await render(
      <DropdownMenu
        trigger={<Text>Open Menu</Text>}
        items={[{ label: "Item 1", onPress: jest.fn() }]}
      />,
    );

    expect(getByText("Open Menu")).toBeTruthy();
  });

  it("handles item press when menu is opened", async () => {
    const mockOnPress = jest.fn();
    const mockDisabledPress = jest.fn();

    const { getByText } = await render(
      <DropdownMenu
        trigger={<Text>Open Menu</Text>}
        items={[
          { label: "Item 1", onPress: mockOnPress },
          { label: "Item 2", onPress: mockDisabledPress, disabled: true },
        ]}
      />,
    );

    fireEvent.press(getByText("Open Menu"));

    await waitFor(() => {
      expect(getByText("Item 1")).toBeTruthy();
    });

    const item1 = getByText("Item 1");
    fireEvent.press(item1);
    expect(mockOnPress).toHaveBeenCalled();

    const item2 = getByText("Item 2");
    fireEvent.press(item2);
    expect(mockDisabledPress).not.toHaveBeenCalled();
  });
});
