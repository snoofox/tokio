import React from "react";
import { render, fireEvent, waitFor } from "../test-utils";
import ResetPassword from "../../app/reset";
import http from "@/libs/http";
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
  beforeEach(() => {
    jest.clearAllMocks();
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

    fireEvent.changeText(getByPlaceholderText("123456"), "123"); // Invalid length
    fireEvent.changeText(getByPlaceholderText("••••••••"), "short"); // Invalid length
    fireEvent.press(getByText("Reset Password"));

    await waitFor(() => {
      expect(getByText("Code must be exactly 6 digits")).toBeTruthy();
      expect(getByText("Password must be at least 8 characters")).toBeTruthy();
    });
  });

  it("shows server error message on failure", async () => {
    (http.post as jest.Mock).mockRejectedValueOnce({
      isAxiosError: true,
      response: { data: { error: "Invalid OTP" }, status: 400 },
    });

    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });

    fireEvent.changeText(getByPlaceholderText("123456"), "123456");
    fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");
    fireEvent.press(getByText("Reset Password"));

    await waitFor(() => {
      expect(getByText("Invalid OTP")).toBeTruthy();
    });
  });

  it("navigates to /login on success", async () => {
    (http.post as jest.Mock).mockResolvedValueOnce({ data: {} });

    const { getByText, getByPlaceholderText } = await render(<ResetPassword />);

    await waitFor(() => {
      expect(getByPlaceholderText("123456")).toBeTruthy();
    });

    fireEvent.changeText(getByPlaceholderText("123456"), "123456");
    fireEvent.changeText(getByPlaceholderText("••••••••"), "newstrongpassword");
    fireEvent.press(getByText("Reset Password"));

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/login");
    });
  });
});
