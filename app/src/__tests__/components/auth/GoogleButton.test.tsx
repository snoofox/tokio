import React from "react";
import { render, fireEvent, waitFor } from "@/__tests__/test-utils";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { GoogleSignin } from "@react-native-google-signin/google-signin";

jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: {
    configure: jest.fn(),
    signIn: jest.fn(),
  },
  isErrorWithCode: jest.fn().mockReturnValue(false),
}));

jest.mock("@/libs/toast", () => ({
  toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() },
}));

jest.mock("expo-auth-session/providers/google", () => ({
  useIdTokenAuthRequest: jest.fn().mockReturnValue([{ type: "request" }, null, jest.fn()]),
}));

jest.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: jest.fn(),
}));

describe("GoogleButton", () => {
  it("renders correctly", async () => {
    const { getByText } = await render(<GoogleButton onSuccess={jest.fn()} />);
    expect(getByText("Continue with Google")).toBeTruthy();
  });

  it("calls onSuccess with idToken after successful native sign in", async () => {
    const mockOnSuccess = jest.fn();
    (GoogleSignin.signIn as jest.Mock).mockResolvedValue({
      type: "success",
      data: { idToken: "test_token" },
    });

    const { getByText } = await render(<GoogleButton onSuccess={mockOnSuccess} />);
    fireEvent.press(getByText("Continue with Google"));

    await waitFor(() => {
      expect(mockOnSuccess).toHaveBeenCalledWith("test_token");
    });
    expect(GoogleSignin.configure).toHaveBeenCalledWith({
      webClientId: expect.stringContaining("apps.googleusercontent.com"),
    });
  });

  it("does not call onSuccess when sign in is cancelled", async () => {
    const mockOnSuccess = jest.fn();
    (GoogleSignin.signIn as jest.Mock).mockResolvedValue({ type: "cancelled" });

    const { getByText } = await render(<GoogleButton onSuccess={mockOnSuccess} />);
    fireEvent.press(getByText("Continue with Google"));

    await waitFor(() => {
      expect(GoogleSignin.signIn).toHaveBeenCalled();
    });
    expect(mockOnSuccess).not.toHaveBeenCalled();
  });
});
