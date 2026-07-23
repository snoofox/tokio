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
  });

  it("renders search screen and fetches results", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ q: "Search" });
    (http.get as jest.Mock).mockResolvedValueOnce({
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
});
