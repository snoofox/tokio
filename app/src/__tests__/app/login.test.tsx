import React from "react";
import { render, fireEvent, waitFor, act } from "../test-utils";
import Login from "../../app/login";
import { useAuth } from "@/ctx/auth";
import http from "@/libs/http";
import { router } from "expo-router";

jest.mock("react-native-keyboard-controller", () => ({
  KeyboardAvoidingView: ({ children }: { children: React.ReactElement }) => <>{children}</>,
}));

jest.mock("@/libs/http", () => ({
  __esModule: true,
  default: {
    post: jest.fn(),
    get: jest.fn(),
  },
}));

jest.mock("@/libs/toast", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("expo-router", () => ({
  router: {
    replace: jest.fn(),
    push: jest.fn(),
  },
  Link: ({ children }: { children: React.ReactElement }) => <>{children}</>,
}));

jest.mock("@/ctx/auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/components/auth/GoogleButton", () => ({
  GoogleButton: () => null,
}));

describe("Login", () => {
  const mockAuthenticate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({
      authenticate: mockAuthenticate,
    });
  });

  it("renders correctly", async () => {
    const { getByText, getByPlaceholderText } = await render(<Login />);
    await waitFor(() => {
      expect(getByText("Welcome back")).toBeTruthy();
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });
  });

  it("shows validation error for invalid credentials", async () => {
    const { getByText, getByPlaceholderText } = await render(<Login />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    fireEvent.changeText(getByPlaceholderText("hello@example.com"), "not-email");
    fireEvent.changeText(getByPlaceholderText("••••••••"), "short");

    await act(async () => {
      fireEvent.press(getByText("Log In"));
    });

    await waitFor(() => {
      expect(getByText("Invalid email address")).toBeTruthy();
      expect(getByText("Password must be at least 8 characters")).toBeTruthy();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  });

  it("shows server error message on failure", async () => {
    (http.post as jest.Mock).mockRejectedValueOnce({
      isAxiosError: true,
      response: { data: { error: "Invalid credentials" }, status: 401 },
    });

    const { getByText, getByPlaceholderText, debug } = await render(<Login />);

    debug();

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com").props.value).toBe("test@example.com");
    });

    await act(async () => {
      fireEvent.press(getByText("Log In"));
    });

    await waitFor(() => {
      expect(getByText("Invalid credentials")).toBeTruthy();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  });

  it("logs in and navigates to home on success", async () => {
    const mockTokens = { access: "acc_token", refresh: "ref_token" };
    const mockUser = { id: "1", email: "test@example.com" };

    (http.post as jest.Mock).mockResolvedValueOnce({ data: mockTokens });
    (http.get as jest.Mock).mockResolvedValueOnce({ data: mockUser });

    const { getByText, getByPlaceholderText } = await render(<Login />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com").props.value).toBe("test@example.com");
    });

    await act(async () => {
      fireEvent.press(getByText("Log In"));
    });

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/(tabs)/home");
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  });
});
