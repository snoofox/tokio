import React from "react";
import { render } from "@/__tests__/test-utils";
import Index from "@/app/index";
import { useAuth } from "@/ctx/auth";
import { router } from "expo-router";

jest.mock("@/ctx/auth", () => ({
  useAuth: jest.fn(),
}));

const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  router: { replace: mockReplace },
  Redirect: ({ href }: { href: string }) => {
    mockReplace(href);
    return null;
  },
  Stack: { Screen: () => null },
}));

describe("Index", () => {
  beforeEach(() => jest.clearAllMocks());

  it("renders nothing while loading", async () => {
    (useAuth as jest.Mock).mockReturnValue({ status: "loading" });
    await render(<Index />);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("redirects to /login when unauthenticated", async () => {
    (useAuth as jest.Mock).mockReturnValue({ status: "unauthenticated" });
    await render(<Index />);
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("redirects to /(tabs)/home when authenticated", async () => {
    (useAuth as jest.Mock).mockReturnValue({ status: "authenticated" });
    await render(<Index />);
    expect(mockReplace).toHaveBeenCalledWith("/(tabs)/home");
  });
});
