import React from "react";
import { render, fireEvent, waitFor, screen } from "@/__tests__/test-utils";
import { cleanup } from "@testing-library/react-native";
import ForgotPassword from "@/app/forgot";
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
    push: jest.fn(),
    back: jest.fn(),
  },
  Link: ({ children }: { children: React.ReactElement }) => <>{children}</>,
}));

describe("ForgotPassword", () => {
  afterEach(async () => {
    await cleanup();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
  });

  it("renders correctly", async () => {
    const { getByText, getByPlaceholderText } = await render(<ForgotPassword />);
    await waitFor(() => {
      expect(getByText("Forgot your password?")).toBeTruthy();
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });
  });

  it("shows validation error for invalid email", async () => {
    await render(<ForgotPassword />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(screen.getByPlaceholderText("hello@example.com"), "not-an-email");
    await fireEvent.press(screen.getByText("Send Reset Code"));

    await waitFor(() => {
      expect(screen.getByText("Invalid email address")).toBeTruthy();
    });
  });

  it("shows server error message on failure", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "User not found" }, status: 404 },
    });

    const { getByText, getByPlaceholderText } = await render(<ForgotPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.press(getByText("Send Reset Code"));

    await waitFor(() => {
      expect(getByText("User not found")).toBeTruthy();
    });
  });

  it("navigates to /reset on success", async () => {
    (http.post as jest.Mock).mockResolvedValue({ data: {} });

    const { getByText, getByPlaceholderText } = await render(<ForgotPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.press(getByText("Send Reset Code"));

    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/reset",
        params: { email: "test@example.com" },
      });
    });
  });

  it("shows rate limit error on 429", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Too Many Requests" }, status: 429 },
    });

    const { getByText, getByPlaceholderText } = await render(<ForgotPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.press(getByText("Send Reset Code"));

    await waitFor(() => {
      expect(getByText("Too Many Requests")).toBeTruthy();
    });
  });

  it("shows timeout error on 504", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Request timeout" }, status: 504 },
    });

    const { getByText, getByPlaceholderText } = await render(<ForgotPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.press(getByText("Send Reset Code"));

    await waitFor(() => {
      expect(getByText("Request timeout")).toBeTruthy();
    });
  });

  it("shows server error on 500", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Internal Server Error" }, status: 500 },
    });

    const { getByText, getByPlaceholderText } = await render(<ForgotPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.press(getByText("Send Reset Code"));

    await waitFor(() => {
      expect(getByText("Internal Server Error")).toBeTruthy();
    });
  });

  it("shows bad request error on 400", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Bad Request" }, status: 400 },
    });

    const { getByText, getByPlaceholderText } = await render(<ForgotPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.press(getByText("Send Reset Code"));

    await waitFor(() => {
      expect(getByText("Bad Request")).toBeTruthy();
    });
  });

  it("shows generic error on network failure", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      request: {},
      message: "Network Error",
    });

    const { getByText, getByPlaceholderText } = await render(<ForgotPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("hello@example.com")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    await fireEvent.press(getByText("Send Reset Code"));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("No internet. Check your connection.");
    });
  });
});
