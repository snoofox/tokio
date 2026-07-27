import React from "react";
import { render, waitFor } from "@/__tests__/test-utils";
import Index from "@/app/index";
import { useAuth } from "@/ctx/auth";
import { router } from "expo-router";
import http from "@/libs/http";

jest.mock("@/ctx/auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("expo-router", () => ({
  router: {
    replace: jest.fn(),
  },
  Stack: {
    Screen: () => null,
  },
}));

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

describe("Index", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
  });

  it("navigates to /login when unauthenticated", async () => {
    (useAuth as jest.Mock).mockReturnValue({ status: "unauthenticated" });
    const { getByText } = await render(<Index />);

    expect(getByText("tokio.")).toBeTruthy();

    await waitFor(
      () => {
        expect(router.replace).toHaveBeenCalledWith("/login");
      },
      { timeout: 3000 },
    );
  });

  it("navigates to /(tabs)/home when authenticated", async () => {
    (useAuth as jest.Mock).mockReturnValue({ status: "authenticated" });
    await render(<Index />);

    await waitFor(
      () => {
        expect(router.replace).toHaveBeenCalledWith("/(tabs)/home");
      },
      { timeout: 3000 },
    );
  });
});
