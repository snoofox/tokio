import React from "react";
import { render, waitFor, screen, fireEvent } from "@/__tests__/test-utils";
import { cleanup } from "@testing-library/react-native";
import Verify from "@/app/verify";
import http from "@/libs/http";
import { useAuth } from "@/ctx/auth";
import { logoutEmitter } from "@/utils/logout";
import { useLocalSearchParams, router } from "expo-router";

jest.mock("@/libs/http", () => ({
  __esModule: true,
  default: {
    post: jest.fn(),
    get: jest.fn(),
  },
}));

jest.mock("@/utils/logout", () => ({
  logoutEmitter: {
    emit: jest.fn(),
    subscribe: jest.fn(() => () => {}),
  },
}));

jest.mock("@/ctx/auth", () => ({
  useAuth: jest.fn(),
}));

const mockAuthenticate = jest.fn();

const unverifiedUser = {
  ID: 1,
  Name: "Test",
  Email: "test@example.com",
  Avatar: "",
  Pics: [],
  Age: 20,
  Gender: "female",
  Currency: "USD",
  Notify: true,
  Verified: false,
};

describe("Verify", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({
      user: unverifiedUser,
      authenticate: mockAuthenticate,
    });
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
  });

  afterEach(async () => {
    await cleanup();
  });

  it("sends a verification email on mount when there is no token", async () => {
    (http.post as jest.Mock).mockResolvedValue({ data: {} });

    await render(<Verify />);

    await waitFor(() => {
      expect(http.post).toHaveBeenCalledWith("/auth/verify-email");
    });
  });

  it("does not start a cooldown on the automatic mount send", async () => {
    (http.post as jest.Mock).mockResolvedValue({ data: {} });

    await render(<Verify />);

    await waitFor(() => {
      expect(http.post).toHaveBeenCalledWith("/auth/verify-email");
    });
    // Calm state: the silent mount send shows "Email sent" but no countdown yet.
    expect(screen.getByText("Email sent")).toBeTruthy();
    expect(screen.getByText("Resend email")).toBeTruthy();
    expect(screen.queryByText(/Resend in \d+s/)).toBeNull();
  });

  it("starts the resend cooldown when the user taps Resend", async () => {
    (http.post as jest.Mock).mockResolvedValue({ data: {} });

    await render(<Verify />);

    await waitFor(() => {
      expect(screen.getByText("Resend email")).toBeTruthy();
    });

    fireEvent.press(screen.getByText("Resend email"));

    await waitFor(() => {
      expect(screen.getByText(/Resend in \d+s/)).toBeTruthy();
    });
  });

  it("starts the resend cooldown from a 429 retry_after", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Too Many Requests", retry_after: 5 }, status: 429 },
    });

    await render(<Verify />);

    await waitFor(() => {
      expect(screen.getByText("Too Many Requests")).toBeTruthy();
    });
    await waitFor(() => {
      expect(screen.getByText(/Resend in \d+s/)).toBeTruthy();
    });
  });

  it("authenticates and redirects to home on successful confirm", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ token: "tok123" });
    (http.post as jest.Mock).mockResolvedValue({ data: { access: "acc", refresh: "ref" } });

    await render(<Verify />);

    await waitFor(() => {
      expect(http.post).toHaveBeenCalledWith(
        "/auth/verify-email/confirm",
        { token: "tok123" },
        { skipAuthRefresh: true },
      );
    });
    await waitFor(() => {
      expect(mockAuthenticate).toHaveBeenCalledWith({ access: "acc", refresh: "ref" });
    });
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/(tabs)/home");
    });
  });

  it("shows confirm error and allows retry", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ token: "tok123" });
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Token expired" }, status: 400 },
    });

    await render(<Verify />);

    await waitFor(() => {
      expect(http.post).toHaveBeenCalledWith(
        "/auth/verify-email/confirm",
        { token: "tok123" },
        { skipAuthRefresh: true },
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Token expired")).toBeTruthy();
    });
    await waitFor(() => {
      expect(screen.getByText("Retry")).toBeTruthy();
    });
  });

  it("refetches /auth/me when the user taps I've already verified", async () => {
    (http.post as jest.Mock).mockResolvedValue({ data: {} });
    (http.get as jest.Mock).mockResolvedValue({
      data: { ...unverifiedUser, Verified: true },
    });

    await render(<Verify />);

    await waitFor(() => {
      expect(screen.getByText("I've already verified")).toBeTruthy();
    });
    fireEvent.press(screen.getByText("I've already verified"));

    await waitFor(() => {
      expect(http.get).toHaveBeenCalledWith("/auth/me", expect.anything());
    });
  });

  it("shows a loading state for an already-verified user instead of a blank screen", async () => {
    (useAuth as jest.Mock).mockReturnValue({
      user: { ...unverifiedUser, Verified: true },
      isFetchingUser: false,
      authenticate: mockAuthenticate,
    });

    await render(<Verify />);

    await waitFor(() => {
      expect(screen.getByTestId("verify-working-on-it")).toBeTruthy();
    });
  });

  it("shows a loading state while an in-app confirm runs for a logged-in user", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ token: "tok123" });
    (http.post as jest.Mock).mockReturnValue(new Promise(() => {}));

    await render(<Verify />);

    await waitFor(() => {
      expect(screen.getByTestId("verify-working-on-it")).toBeTruthy();
    });
    expect(screen.queryByText("Check your email")).toBeNull();
  });

  it("shows a loading state while /auth/me resolves after confirm (no session)", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ token: "tok123" });
    (http.post as jest.Mock).mockResolvedValue({ data: { access: "acc", refresh: "ref" } });
    (useAuth as jest.Mock).mockReturnValue({
      user: undefined,
      isFetchingUser: true,
      authenticate: mockAuthenticate,
    });

    await render(<Verify />);

    await waitFor(() => {
      expect(screen.getByTestId("verify-working-on-it")).toBeTruthy();
    });
    expect(screen.queryByText("Log In")).toBeNull();
    expect(logoutEmitter.emit as jest.Mock).not.toHaveBeenCalled();
  });

  it("shows the log-in fallback when there is no session after confirm", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ token: "tok123" });
    (http.post as jest.Mock).mockResolvedValue({ data: { access: "acc", refresh: "ref" } });
    (useAuth as jest.Mock).mockReturnValue({
      user: undefined,
      isFetchingUser: false,
      authenticate: mockAuthenticate,
    });

    await render(<Verify />);

    await waitFor(() => {
      expect(screen.getByText("You're verified.")).toBeTruthy();
      expect(screen.getByText("Log In")).toBeTruthy();
    });
  });
});
