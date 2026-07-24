import React from "react";
import { render, fireEvent, waitFor, screen } from "@/__tests__/test-utils";
import { cleanup } from "@testing-library/react-native";
import ResetPassword from "@/app/reset";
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
    replace: jest.fn(),
  },
  useLocalSearchParams: () => ({ email: "test@example.com" }),
  Link: ({ children }: { children: React.ReactElement }) => <>{children}</>,
}));

describe("ResetPassword", () => {
  afterEach(async () => {
    await cleanup();
  });

  it("renders correctly", async () => {
    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);
    await waitFor(() => {
      expect(getByText("Set new password")).toBeTruthy();
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });
  });

  it("shows validation errors for invalid inputs", async () => {
    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("123456"), "123"); // Invalid length
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "short"); // Invalid length
    await fireEvent.press(getByText("Reset Password"));

    await waitFor(() => {
      expect(getByText("Code must be exactly 6 digits")).toBeTruthy();
      expect(getByText("Password must be at least 8 characters")).toBeTruthy();
    });
  });

  it("shows server error message on failure", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Invalid OTP" }, status: 400 },
    });

    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });

    await fireEvent.changeText(screen.getByPlaceholderText("123456"), "654321");
    await fireEvent.changeText(screen.getByPlaceholderText("••••••••"), "newpassword");
    await fireEvent.press(screen.getByText("Reset Password"));

    await waitFor(() => {
      expect(getByText("Invalid OTP")).toBeTruthy();
    });
  });

  it("navigates to /login on success", async () => {
    (http.post as jest.Mock).mockResolvedValue({ data: {} });

    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });

    await fireEvent.changeText(getByPlaceholderText("123456"), "123456");
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");

    await fireEvent.press(getByText("Reset Password"));

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/login");
    });
  });

  it("shows rate limit error on 429", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Too Many Requests" }, status: 429 },
    });

    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });

    await fireEvent.changeText(screen.getByPlaceholderText("123456"), "123456");
    await fireEvent.changeText(screen.getByPlaceholderText("••••••••"), "newpassword");
    await fireEvent.press(screen.getByText("Reset Password"));

    await waitFor(() => {
      expect(getByText("Too Many Requests")).toBeTruthy();
    });
  });

  it("shows timeout error on 504", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Request timeout" }, status: 504 },
    });

    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });

    await fireEvent.changeText(screen.getByPlaceholderText("123456"), "123456");
    await fireEvent.changeText(screen.getByPlaceholderText("••••••••"), "newpassword");
    await fireEvent.press(screen.getByText("Reset Password"));

    await waitFor(() => {
      expect(getByText("Request timeout")).toBeTruthy();
    });
  });

  it("shows server error on 500", async () => {
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Internal Server Error" }, status: 500 },
    });

    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });

    await fireEvent.changeText(screen.getByPlaceholderText("123456"), "123456");
    await fireEvent.changeText(screen.getByPlaceholderText("••••••••"), "newpassword");
    await fireEvent.press(screen.getByText("Reset Password"));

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

    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });

    await fireEvent.changeText(screen.getByPlaceholderText("123456"), "123456");
    await fireEvent.changeText(screen.getByPlaceholderText("••••••••"), "newpassword");
    await fireEvent.press(screen.getByText("Reset Password"));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("No internet. Check your connection.");
    });
  });
});
