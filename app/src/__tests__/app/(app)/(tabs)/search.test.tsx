import React from "react";
import { render, screen, waitFor } from "@/__tests__/test-utils";

import Search from "@/app/(app)/(tabs)/search";
import http from "@/libs/http";
import { useLocalSearchParams } from "expo-router";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => true,
}));

describe("Search Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
  });

  it("renders search screen and fetches results", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ q: "Search" });
    (http.get as jest.Mock).mockResolvedValue({
      data: {
        next: false,
        products: [
          {
            ID: 456,
            Title: "Search Product",
            Brand: "Search Brand",
            Currency: "USD",
            Price: "15.00",
            Category: "Bottoms",
          },
        ],
        facets: {
          brands: [{ name: "Search Brand" }],
          colors: [{ name: "Red" }],
          fabrics: [{ name: "Cotton" }],
        },
      },
    });

    await render(<Search />);

    // Check for "Search products..." input placeholder
    expect(screen.getByPlaceholderText("Search products...")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("Search Product")).toBeTruthy();
    });
  });

  it("handles 429 Too Many Requests gracefully", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ q: "Search" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 429, data: { error: "Too Many Requests" } },
    });

    await render(<Search />);
    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeTruthy();
    });
  });

  it("handles 504 Gateway Timeout gracefully", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ q: "Search" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 504 },
    });

    await render(<Search />);
    await waitFor(() => {
      expect(screen.getByText("Request Timeout")).toBeTruthy();
    });
  });

  it("handles 401 Unauthorized gracefully", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ q: "Search" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 401 },
    });

    await render(<Search />);
    await waitFor(() => {
      expect(screen.getByText("Session Expired")).toBeTruthy();
      expect(screen.getByText("Your session has expired.")).toBeTruthy();
    });
  });

  it("handles 403 Forbidden gracefully", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ q: "Search" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 403 },
    });

    await render(<Search />);
    await waitFor(() => {
      expect(screen.getByText("Session Expired")).toBeTruthy();
      expect(screen.getByText("An unexpected error occurred.")).toBeTruthy();
    });
  });

  it("handles 500 Internal Server Error gracefully", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ q: "Search" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 500, data: { error: "Internal Server Error" } },
    });

    await render(<Search />);
    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeTruthy();
      expect(screen.getByText("We couldn't load the data.")).toBeTruthy();
    });
  });

  it("handles network error gracefully", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ q: "Search" });
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      // No response object for network error
    });

    await render(<Search />);
    await waitFor(() => {
      expect(screen.getByText("Connection Lost")).toBeTruthy();
      expect(screen.getByText("Please check your internet connection.")).toBeTruthy();
    });
  });
});
