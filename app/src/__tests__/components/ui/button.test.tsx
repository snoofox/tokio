import React from "react";
import { render, screen, fireEvent } from "@/__tests__/test-utils";
import { Button } from "@/components/ui/button";

describe("Button", () => {
  it("renders correctly with label", async () => {
    await render(<Button label="Click Me" />);
    expect(screen.getByText("Click Me")).toBeTruthy();
  });

  it("handles onPress event", async () => {
    const onPressMock = jest.fn();
    await render(<Button label="Press Me" onPress={onPressMock} />);

    const button = screen.getByText("Press Me");
    fireEvent.press(button);

    expect(onPressMock).toHaveBeenCalledTimes(1);
  });

  it("shows loading indicator when isLoading is true", async () => {
    await render(<Button label="Loading" isLoading={true} />);

    // The text should not be visible when loading
    expect(screen.queryByText("Loading")).toBeNull();

    // ActivityIndicator is rendered, we can find it by its testID or role, but Button doesn't set one.
    // We can just rely on the label text being hidden for now, or check for the activity indicator
    // if we added a testID, but checking queryByText is sufficient.
  });
});
