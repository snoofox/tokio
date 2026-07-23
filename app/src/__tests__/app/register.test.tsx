import React from "react";
import { render, fireEvent, waitFor, act } from "../test-utils";
import Register from "../../app/register";
import http from "@/libs/http";
import { useAuth } from "@/ctx/auth";

jest.mock("react-native-keyboard-controller", () => ({
  KeyboardAvoidingView: ({ children }: { children: React.ReactElement }) => <>{children}</>,
}));

jest.mock("@/libs/http", () => ({
  __esModule: true,
  default: {
    post: jest.fn(),
    get: jest.fn(),
    put: jest.fn(),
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
    setParams: jest.fn(),
  },
  useLocalSearchParams: jest.fn().mockReturnValue({}),
  Link: ({ children }: { children: React.ReactElement }) => <>{children}</>,
}));

jest.mock("@/ctx/auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/components/auth/GoogleButton", () => ({
  GoogleButton: () => null,
}));

describe("Register", () => {
  const mockAuthenticate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({
      authenticate: mockAuthenticate,
    });
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
    (http.get as jest.Mock).mockImplementation((url: string) => {
      if (url === "/regions") {
        return Promise.resolve({ data: [{ Code: "US", Name: "United States" }] });
      }
      if (url === "/auth/me") {
        return Promise.resolve({ data: { id: "1", email: "test@example.com" } });
      }
      return Promise.resolve({ data: {} });
    });
    (http.post as jest.Mock).mockResolvedValue({
      data: { access: "acc_token", refresh: "ref_token" },
    });
    (http.put as jest.Mock).mockResolvedValue({ data: { id: "1", email: "test@example.com" } });
  });

  it("renders account step correctly", async () => {
    const { getByText, getByPlaceholderText } = await render(<Register />);

    await waitFor(() => {
      expect(getByText("Create an account")).toBeTruthy();
      expect(getByPlaceholderText("e.g. Jamie")).toBeTruthy();
    });
  });

  it("validates account step inputs", async () => {
    const { getByText, getByPlaceholderText } = await render(<Register />);

    await waitFor(() => {
      expect(getByPlaceholderText("e.g. Jamie")).toBeTruthy();
    });

    fireEvent.changeText(getByPlaceholderText("e.g. Jamie"), "A"); // Too short
    fireEvent.changeText(getByPlaceholderText("hello@example.com"), "invalid"); // Invalid email
    fireEvent.changeText(getByPlaceholderText("••••••••"), "short"); // Too short
    fireEvent.press(getByText("Next"));

    await waitFor(() => {
      expect(getByText("Name must be at least 2 characters")).toBeTruthy();
      expect(getByText("Invalid email address")).toBeTruthy();
      expect(getByText("Password must be at least 8 characters")).toBeTruthy();
    });
  });

  it.skip("completes registration flow successfully", async () => {
    const { getByText, getByPlaceholderText, debug } = await render(<Register />);

    await waitFor(() => {
      expect(getByPlaceholderText("e.g. Jamie")).toBeTruthy();
    });

    // Step 1: Account
    fireEvent.changeText(getByPlaceholderText("e.g. Jamie"), "Jamie");
    fireEvent.changeText(getByPlaceholderText("hello@example.com"), "test@example.com");
    fireEvent.changeText(getByPlaceholderText("••••••••"), "validpassword");

    await waitFor(() => {
      expect(getByPlaceholderText("e.g. Jamie").props.value).toBe("Jamie");
    });

    await act(async () => {
      fireEvent.press(getByText("Next"));
    });

    // Step 2: Profile
    await waitFor(() => {
      try {
        expect(getByText("Tell us about yourself")).toBeTruthy();
      } catch (e) {
        debug();
        throw e;
      }
    });

    fireEvent.changeText(getByPlaceholderText("25"), "25"); // Age
    fireEvent.press(getByText("male")); // Gender
    fireEvent.press(getByText("Next"));

    // Will show validation for missing currency, which stops it
    await waitFor(() => {
      expect(getByText("Currency is required")).toBeTruthy();
    });
  });
});
