import React from "react";
import { render, screen, waitFor } from "@/__tests__/test-utils";

import Home from "@/app/(app)/(tabs)/home";
import http from "@/libs/http";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => true,
}));

describe("Home Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
  });

  it("renders correctly and fetches feed", async () => {
    (http.get as jest.Mock).mockResolvedValue({
      data: {
        next: false,
        page: 1,
        products: [
          {
            ID: "123",
            Title: "Test Product",
            Brand: "Test Brand",
            Currency: "USD",
            Price: "10.00",
            Category: "Tops",
          },
        ],
      },
    });

    await render(<Home />);

    await waitFor(() => {
      expect(screen.getByText("Test Product")).toBeTruthy();
    });
  });

  it("handles 429 Too Many Requests gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 429, data: { error: "Too Many Requests" } },
    });

    await render(<Home />);
    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeTruthy();
    });
  });

  it("handles 504 Gateway Timeout gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 504 },
    });

    await render(<Home />);
    await waitFor(() => {
      expect(screen.getByText("Request Timeout")).toBeTruthy();
    });
  });

  it("handles 401 Unauthorized gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 401 },
    });

    await render(<Home />);
    await waitFor(() => {
      expect(screen.getByText("Session Expired")).toBeTruthy();
      expect(screen.getByText("Your session has expired.")).toBeTruthy();
    });
  });

  it("handles 403 Forbidden gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 403 },
    });

    await render(<Home />);
    await waitFor(() => {
      expect(screen.getByText("Session Expired")).toBeTruthy();
      expect(screen.getByText("An unexpected error occurred.")).toBeTruthy();
    });
  });

  it("handles 404 Not Found gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 404 },
    });

    await render(<Home />);
    await waitFor(() => {
      expect(screen.getByText("Not Found")).toBeTruthy();
      expect(screen.getByText("The page you're looking for doesn't exist.")).toBeTruthy();
    });
  });

  it("handles 500 Internal Server Error gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 500, data: { error: "Internal Server Error" } },
    });

    await render(<Home />);
    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeTruthy();
      expect(screen.getByText("We couldn't load the data.")).toBeTruthy();
    });
  });

  it("handles network error gracefully", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
    });

    await render(<Home />);
    await waitFor(() => {
      expect(screen.getByText("Connection Lost")).toBeTruthy();
      expect(screen.getByText("Please check your internet connection.")).toBeTruthy();
    });
  });
});
