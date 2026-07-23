import React from "react";
import { render, fireEvent } from "@/__tests__/test-utils";
import Await from "@/components/ui/await";
import { Text } from "react-native";

jest.mock("@/assets/svg/undraw_connection-lost_am29.svg", () => "ConnectionLostSvg");
jest.mock("@/assets/svg/undraw_access-denied_krem.svg", () => "AccessDeniedSvg");
jest.mock("@/assets/svg/undraw_files-missing_ntwe.svg", () => "FilesMissingSvg");
jest.mock("@/assets/svg/undraw_server-down_lxs9.svg", () => "ServerDownSvg");
jest.mock("@/assets/svg/undraw_not-found_6bgl.svg", () => "NotFoundSvg");

describe("Await", () => {
  it("renders loader when pending", async () => {
    const state = {
      isPending: true,
      isSuccess: false,
      error: null,
      refetch: jest.fn(),
      data: null,
    };
    const { getByTestId } = await render(
      <Await state={state as never}>
        <Text>Loaded Data</Text>
      </Await>,
    );
    expect(getByTestId("loader")).toBeTruthy();
  });

  it("renders fallback when pending and fallback is provided", async () => {
    const state = {
      isPending: true,
      isSuccess: false,
      error: null,
      refetch: jest.fn(),
      data: null,
    };
    const { getByText } = await render(
      <Await state={state as never} fallback={<Text>Custom Fallback</Text>}>
        <Text>Loaded Data</Text>
      </Await>,
    );
    expect(getByText("Custom Fallback")).toBeTruthy();
  });

  it("renders data when success", async () => {
    const state = {
      isPending: false,
      isSuccess: true,
      error: null,
      refetch: jest.fn(),
      data: "Success!",
    };
    const { getByText } = await render(
      <Await state={state as never}>{(data) => <Text>{data as string}</Text>}</Await>,
    );
    expect(getByText("Success!")).toBeTruthy();
  });

  it("renders error state", async () => {
    const state = {
      isPending: false,
      isSuccess: false,
      error: { type: "network" },
      refetch: jest.fn(),
      data: null,
    };
    const { getByText } = await render(
      <Await state={state as never}>
        <Text>Loaded Data</Text>
      </Await>,
    );
    expect(getByText("Connection Lost")).toBeTruthy();

    fireEvent.press(getByText("Try again"));
    expect(state.refetch).toHaveBeenCalled();
  });
});
