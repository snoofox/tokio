import React from "react";
import { render, fireEvent, waitFor, act } from "@/__tests__/test-utils";
import Register from "@/app/register";
import http from "@/libs/http";
import { useAuth } from "@/ctx/auth";
import { useLocalSearchParams } from "expo-router";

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

jest.mock("@/components/auth/GoogleButton", () => {
  const { TouchableOpacity, Text } = require("react-native");
  return {
    GoogleButton: ({ onSuccess }: { onSuccess: (val: string) => void }) => {
      return (
        <TouchableOpacity testID="google-btn" onPress={() => onSuccess("test_token")}>
          <Text>google_btn</Text>
        </TouchableOpacity>
      );
    },
  };
});

jest.mock("@/components/ui/select", () => ({
  Select: ({
    onValueChange,
    placeholder,
  }: {
    onValueChange: (val: string) => void;
    placeholder?: string;
  }) => {
    const { TouchableOpacity, Text } = require("react-native");
    return (
      <TouchableOpacity testID="select-currency" onPress={() => onValueChange("US")}>
        <Text>{placeholder}</Text>
      </TouchableOpacity>
    );
  },
}));

describe("Register", () => {
  const mockAuthenticate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();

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

    await fireEvent.changeText(getByPlaceholderText("e.g. Jamie"), "A"); // Too short
    await fireEvent.changeText(getByPlaceholderText("hello@example.com"), "invalid"); // Invalid email
    await fireEvent.changeText(getByPlaceholderText("••••••••"), "short"); // Too short

    await act(async () => {
      await fireEvent.press(getByText("Next"));
    });

    await waitFor(() => {
      expect(getByText("Name must be at least 2 characters")).toBeTruthy();
      expect(getByText("Invalid email address")).toBeTruthy();
      expect(getByText("Password must be at least 8 characters")).toBeTruthy();
    });
  });
});
