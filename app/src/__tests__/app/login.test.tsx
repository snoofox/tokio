import React from "react";
import { render, fireEvent, waitFor, cleanup } from "@/__tests__/test-utils";
import Login from "@/app/login";
import { useAuth } from "@/ctx/auth";
import http from "@/libs/http";
import { toast } from "@/libs/toast";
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
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
    (useAuth as jest.Mock).mockReturnValue({
      authenticate: mockAuthenticate,
    });
  });

  afterEach(async () => {
    await cleanup();
  });

  it("shows server error message on failure", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Invalid credentials" }, status: 401 },
    });

    const { getByText, getByPlaceholderText } = await render(<Login />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com").props.value).toBe("test@example.com");
    });

    await fireEvent.press(getByText("Log In"));

    await waitFor(() => {
      expect(getByText("Invalid credentials")).toBeTruthy();
    });
  });

  it("shows rate limit error on 429", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Too Many Requests" }, status: 429 },
    });

    const { getByText, getByPlaceholderText } = await render(<Login />);

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");
    await fireEvent.press(getByText("Log In"));

    await waitFor(() => {
      expect(getByText("Too Many Requests")).toBeTruthy();
    });
  });

  it("shows timeout error on 504", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Request timeout" }, status: 504 },
    });

    const { getByText, getByPlaceholderText } = await render(<Login />);

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");
    await fireEvent.press(getByText("Log In"));

    await waitFor(() => {
      expect(getByText("Request timeout")).toBeTruthy();
    });
  });

  it("shows bad request error on 400", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Bad Request" }, status: 400 },
    });

    const { getByText, getByPlaceholderText } = await render(<Login />);

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");
    await fireEvent.press(getByText("Log In"));

    await waitFor(() => {
      expect(getByText("Bad Request")).toBeTruthy();
    });
  });

  it("shows server error on 500", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Internal Server Error" }, status: 500 },
    });

    const { getByText, getByPlaceholderText } = await render(<Login />);

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");
    await fireEvent.press(getByText("Log In"));

    await waitFor(() => {
      expect(getByText("Internal Server Error")).toBeTruthy();
    });
  });

  it("shows generic error on network failure", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      request: {},
      message: "Network Error",
    });

    const { getByText, getByPlaceholderText } = await render(<Login />);

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");
    await fireEvent.press(getByText("Log In"));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("No internet. Check your connection.");
    });
  });

  it("renders correctly", async () => {
    const { getByText, getByPlaceholderText, debug } = await render(<Login />);
    try {
      await waitFor(() => {
        expect(getByText("Welcome back")).toBeTruthy();
        expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
      });
    } catch (e) {
      debug();
      throw e;
    }
  });

  it("shows validation error for invalid credentials", async () => {
    const { getByText, getByPlaceholderText } = await render(<Login />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "not-email");
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "short");

    await fireEvent.press(getByText("Log In"));

    await waitFor(() => {
      expect(getByText("Invalid email address")).toBeTruthy();
      expect(getByText("Password must be at least 8 characters")).toBeTruthy();
    });
  });

  it("logs in and navigates to home on success", async () => {
    const mockTokens = { access: "acc_token", refresh: "ref_token" };
    const mockUser = { id: "1", email: "test@example.com", Verified: true };

    (http.post as jest.Mock).mockResolvedValue({ data: mockTokens });
    (http.get as jest.Mock).mockResolvedValue({ data: mockUser });

    const { getByText, getByPlaceholderText } = await render(<Login />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com").props.value).toBe("test@example.com");
    });

    await fireEvent.press(getByText("Log In"));

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/(tabs)/home");
    });
  });
});
