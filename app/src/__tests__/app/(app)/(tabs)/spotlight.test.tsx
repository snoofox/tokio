import React from "react";
import { render, screen, waitFor } from "../../../../__tests__/test-utils";
import Spotlight from "../../../../app/(app)/(tabs)/spotlight";
import http from "@/libs/http";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
}));

describe("Spotlight Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders spotlight screen and chat history", async () => {
    (http.get as jest.Mock).mockResolvedValueOnce({
      data: {
        title: "Test Chat",
        messages: [
          {
            id: "msg1",
            role: "user",
            content: [{ type: "text", text: "Hello Tokio" }],
          },
          {
            id: "msg2",
            role: "assistant",
            content: [{ type: "text", text: "Hi! How can I help you style today?" }],
          },
        ],
      },
    });

    await render(<Spotlight />);

    await waitFor(() => {
      expect(screen.getByText("Hello Tokio")).toBeTruthy();
      expect(screen.getByText("Hi! How can I help you style today?")).toBeTruthy();
    });
  });
});
