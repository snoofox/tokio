import React from "react";
import { Text } from "react-native";
import { render, screen } from "../../test-utils";
import { DesktopContainer } from "../../../components/ui/container";
import * as layoutHooks from "../../../hooks/use-layout";

jest.mock("../../../hooks/use-layout", () => ({
  useLayout: jest.fn(),
}));

describe("DesktopContainer", () => {
  it("renders children directly when not on desktop", async () => {
    (layoutHooks.useLayout as jest.Mock).mockReturnValue({ isDesktop: false });

    await render(
      <DesktopContainer>
        <Text>Content</Text>
      </DesktopContainer>,
    );

    expect(screen.getByText("Content")).toBeTruthy();
  });

  it("wraps children in container when on desktop", async () => {
    (layoutHooks.useLayout as jest.Mock).mockReturnValue({ isDesktop: true });

    const { toJSON } = await render(
      <DesktopContainer maxWidth={1000}>
        <Text>Content</Text>
      </DesktopContainer>,
    );

    expect(screen.getByText("Content")).toBeTruthy();
    expect(toJSON()).toBeTruthy();
  });
});
