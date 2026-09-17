import React from "react";
import { render, screen, waitFor, fireEvent } from "@/__tests__/test-utils";

import ProfileScreen from "@/app/(app)/(tabs)/profile";
import { logoutEmitter } from "@/utils/logout";
import { SITE_URL } from "@/utils/cfg";
import * as WebBrowser from "expo-web-browser";
import http from "@/libs/http";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  delete: jest.fn(),
  put: jest.fn(),
}));

jest.mock("@/utils/logout", () => ({
  logoutEmitter: {
    emit: jest.fn(),
    subscribe: jest.fn(() => () => {}),
  },
}));

describe("Profile Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
  });

  it("renders profile and fetches user data", async () => {
    (http.get as jest.Mock).mockResolvedValue({
      data: {
        ID: "123",
        Email: "test@example.com",
        Name: "Test User",
        Stats: {
          likes: 42,
          comments: 7,
        },
      },
    });

    await render(<ProfileScreen />);

    await waitFor(() => {
      expect(screen.getByText("Test User")).toBeTruthy();
      expect(screen.getByText("test@example.com")).toBeTruthy();
      expect(screen.getByText("42")).toBeTruthy(); // Likes count
      expect(screen.getByText("7")).toBeTruthy(); // Comments count
    });
  });

  it("handles 401 Unauthorized gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 401 },
    });
    await render(<ProfileScreen />);
    await waitFor(() => {
      expect(screen.getByText("Your session has expired.")).toBeTruthy();
    });
  });

  it("handles 403 Forbidden gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 403 },
    });
    await render(<ProfileScreen />);
    await waitFor(() => {
      expect(screen.getByText("Session Expired")).toBeTruthy();
    });
  });

  it("handles 404 Not Found gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 404 },
    });
    await render(<ProfileScreen />);
    await waitFor(() => {
      expect(screen.getByText("Not Found")).toBeTruthy();
    });
  });

  it("handles 429 Too Many Requests gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 429, data: { error: "Too Many Requests" } },
    });
    await render(<ProfileScreen />);
    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeTruthy();
    });
  });

  it("handles 500 Server error gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 500 },
    });
    await render(<ProfileScreen />);
    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeTruthy();
    });
  });

  it("handles 504 Gateway Timeout gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 504 },
    });
    await render(<ProfileScreen />);
    await waitFor(() => {
      expect(screen.getByText("Request Timeout")).toBeTruthy();
    });
  });

  it("handles Network Error gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
    });
    await render(<ProfileScreen />);
    await waitFor(() => {
      expect(screen.getByText("Connection Lost")).toBeTruthy();
    });
  });

  it("disables the logout button after first press to prevent rapid double logout", async () => {
    (http.get as jest.Mock).mockResolvedValue({
      data: {
        ID: "123",
        Email: "test@example.com",
        Name: "Test User",
        Stats: { likes: 42, comments: 7 },
      },
    });
    const emitSpy = logoutEmitter.emit as jest.Mock;
    emitSpy.mockClear();

    await render(<ProfileScreen />);

    await waitFor(() => {
      expect(screen.getByText("Test User")).toBeTruthy();
    });

    const logoutBtn = screen.getByTestId("logout-btn");
    await fireEvent.press(logoutBtn);

    // First press fires logout once and enters the loading state.
    expect(emitSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.getByText("Logging out…")).toBeTruthy();
    });

    // A rapid second press is ignored — logout only fires once.
    await fireEvent.press(logoutBtn);
    expect(emitSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["menu-privacy-policy", `${SITE_URL}/privacy-policy`],
    ["menu-terms-of-service", `${SITE_URL}/tos`],
  ])("opens %s in an in-app browser (%s)", async (testID, url) => {
    (http.get as jest.Mock).mockResolvedValue({
      data: {
        ID: "123",
        Email: "test@example.com",
        Name: "Test User",
        Stats: { likes: 42, comments: 7 },
      },
    });
    const openSpy = WebBrowser.openBrowserAsync as jest.Mock;
    openSpy.mockClear();

    await render(<ProfileScreen />);

    await waitFor(() => {
      expect(screen.getByTestId(testID)).toBeTruthy();
    });

    await fireEvent.press(screen.getByTestId(testID));
    expect(openSpy).toHaveBeenCalledWith(url);
  });
});
