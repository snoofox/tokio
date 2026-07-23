import React from "react";
import { render, screen, waitFor } from "../../../../__tests__/test-utils";
import Home from "../../../../app/(app)/(tabs)/home";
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
  });

  it("renders correctly and fetches feed", async () => {
    (http.get as jest.Mock).mockResolvedValueOnce({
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

    // Wait for product to be rendered
    await waitFor(() => {
      expect(screen.getByText("Test Product")).toBeTruthy();
    });
  });
});
