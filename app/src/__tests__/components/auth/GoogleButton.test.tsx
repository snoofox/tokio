import React from "react";
import { render, fireEvent, waitFor } from "@/__tests__/test-utils";
import { GoogleButton } from "@/components/auth/GoogleButton";
import * as Google from "expo-auth-session/providers/google";

jest.mock("expo-auth-session/providers/google", () => ({
  useIdTokenAuthRequest: jest.fn(),
}));

jest.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: jest.fn(),
}));

describe("GoogleButton", () => {
  const mockPromptAsync = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (Google.useIdTokenAuthRequest as jest.Mock).mockReturnValue([
      { type: "request" }, // request
      null, // response
      mockPromptAsync, // promptAsync
    ]);
  });

  it("renders correctly", async () => {
    const { getByText } = await render(<GoogleButton onSuccess={jest.fn()} />);
    expect(getByText("Continue with Google")).toBeTruthy();
  });

  it("calls promptAsync when pressed", async () => {
    const { getByText } = await render(<GoogleButton onSuccess={jest.fn()} />);
    fireEvent.press(getByText("Continue with Google"));
    expect(mockPromptAsync).toHaveBeenCalled();
  });

  it("calls onSuccess when response is success and has id_token", async () => {
    const mockOnSuccess = jest.fn();
    (Google.useIdTokenAuthRequest as jest.Mock).mockReturnValue([
      { type: "request" },
      { type: "success", params: { id_token: "test_token" } },
      mockPromptAsync,
    ]);

    await render(<GoogleButton onSuccess={mockOnSuccess} />);

    await waitFor(() => {
      expect(mockOnSuccess).toHaveBeenCalledWith("test_token");
    });
  });
});
