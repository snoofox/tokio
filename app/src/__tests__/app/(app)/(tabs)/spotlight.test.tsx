import React from "react";
import { render, screen, waitFor } from "@/__tests__/test-utils";

import Spotlight from "@/app/(app)/(tabs)/spotlight";
import http from "@/libs/http";
import { useLocalSearchParams } from "expo-router";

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
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
  });

  it("renders spotlight screen and chat history", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockResolvedValue({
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

    expect(screen.getByText("Hello Tokio").props.selectable).toBe(true);
    expect(screen.getByText("Hi! How can I help you style today?").props.selectable).toBe(true);
  });
  it("displays error on rate limit (429)", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 429, data: { error: "Too Many Requests" } },
    });

    await render(<Spotlight />);
    await waitFor(() => {
      expect(screen.getByText("Failed to load chat history.")).toBeTruthy();
    });
  });

  it("displays error on timeout (504)", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 504 },
    });

    await render(<Spotlight />);
    await waitFor(() => {
      expect(screen.getByText("Failed to load chat history.")).toBeTruthy();
    });
  });

  it("displays error on unauthorized (401)", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 401 },
    });

    await render(<Spotlight />);
    await waitFor(() => {
      expect(screen.getByText("Failed to load chat history.")).toBeTruthy();
    });
  });

  it("displays error on forbidden (403)", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 403 },
    });

    await render(<Spotlight />);
    await waitFor(() => {
      expect(screen.getByText("Failed to load chat history.")).toBeTruthy();
    });
  });

  it("displays error on not found (404)", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 404 },
    });

    await render(<Spotlight />);
    await waitFor(() => {
      expect(screen.getByText("Failed to load chat history.")).toBeTruthy();
    });
  });

  it("displays error on server error (500)", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 500 },
    });

    await render(<Spotlight />);
    await waitFor(() => {
      expect(screen.getByText("Failed to load chat history.")).toBeTruthy();
    });
  });

  it("displays error on network error", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
    });

    await render(<Spotlight />);
    await waitFor(() => {
      expect(screen.getByText("Failed to load chat history.")).toBeTruthy();
    });
  });
});
