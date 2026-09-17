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
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 1 },
}));

jest.mock("expo-linear-gradient", () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => <>{children}</>,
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
            content: [{ type: "text", text: "Hello tokio" }],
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
      expect(screen.getByText("Hello tokio")).toBeTruthy();
      expect(screen.getByText("Hi! How can I help you style today?")).toBeTruthy();
    });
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

  it("renders try-on card with upload prompt", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockResolvedValue({
      data: {
        title: "Test Chat",
        messages: [
          {
            id: "msg1",
            role: "assistant",
            content: [
              { type: "text", text: "Here it is." },
              { type: "try_on", productId: "p1", title: "Cotton Shirt" },
            ],
          },
        ],
      },
    });

    await render(<Spotlight />);

    await waitFor(() => {
      expect(screen.getByTestId("tryon-photo-btn")).toBeTruthy();
      expect(screen.getByText("Upload photo")).toBeTruthy();
    });
  });

  it("masks user photos with a privacy notice", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ threadId: "123" });
    (http.get as jest.Mock).mockResolvedValue({
      data: {
        title: "Test Chat",
        messages: [{ id: "msg1", role: "user", content: [{ type: "image_private" }] }],
      },
    });

    await render(<Spotlight />);

    await waitFor(() => {
      expect(
        screen.getByText("Photo hidden for privacy. Your images are never saved in chat history."),
      ).toBeTruthy();
    });
  });
});
