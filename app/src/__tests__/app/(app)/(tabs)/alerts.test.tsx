import React from "react";
import { render, screen, waitFor, fireEvent } from "@/__tests__/test-utils";
import { cleanup } from "@testing-library/react-native";

import AlertsScreen from "@/app/(app)/(tabs)/alerts";
import http from "@/libs/http";
import { toast } from "@/libs/toast";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
  delete: jest.fn(),
}));

jest.mock("@/libs/toast", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  },
}));

describe("Alerts Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
  });

  afterEach(async () => {
    await cleanup();
  });

  it("renders alerts", async () => {
    (http.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url === "/alerts") {
        return {
          data: {
            alerts: [
              {
                ID: 1,
                TargetPrice: 10,
                IsActive: true,
                Product: {
                  ID: "p1",
                  Title: "Tracked Product",
                  Price: 20,
                  Currency: "USD",
                  Images: ["https://example.com/img.jpg"],
                },
              },
            ],
          },
        };
      }
      return { data: { products: [], next: false } };
    });

    await render(<AlertsScreen />);

    expect(screen.getByText("Price Tracker")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("Tracked Product")).toBeTruthy();
    });
  });
  it("displays rate limit error", async () => {
    (http.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url === "/alerts")
        throw {
          isAxiosError: true,
          response: { status: 429, data: { error: "Too Many Requests" } },
        };
      return { data: { products: [], next: false } };
    });
    await render(<AlertsScreen />);
    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeTruthy();
    });
  });

  it("displays timeout error", async () => {
    (http.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url === "/alerts") throw { isAxiosError: true, response: { status: 504 } };
      return { data: { products: [], next: false } };
    });
    await render(<AlertsScreen />);
    await waitFor(() => {
      expect(screen.getByText("Request Timeout")).toBeTruthy();
    });
  });

  it("displays unauthorized error", async () => {
    (http.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url === "/alerts") throw { isAxiosError: true, response: { status: 401 } };
      return { data: { products: [], next: false } };
    });
    await render(<AlertsScreen />);
    await waitFor(() => {
      expect(screen.getByText("Session Expired")).toBeTruthy();
    });
  });

  it("skips the toast on a 402 paywall when creating an alert", async () => {
    (http.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url === "/alerts") return { data: { alerts: [] } };
      if (url === "/likes") return { data: { page: 1, products: [], next: false } };
      if (url.startsWith("/search")) {
        return {
          data: {
            products: [{ ID: "p1", Title: "Sneaky Shoe", Price: "100", Currency: "USD" }],
          },
        };
      }
      return { data: {} };
    });
    (http.post as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 402 },
    });

    await render(<AlertsScreen />);
    await waitFor(() => expect(screen.getByText("Price Tracker")).toBeTruthy());

    fireEvent.changeText(screen.getByTestId("alert-search-input"), "shoes");
    await waitFor(() => expect(screen.getByTestId("product-row-p1")).toBeTruthy());
    fireEvent.press(screen.getByTestId("product-row-p1"));
    await waitFor(() => expect(screen.getByText("Set Your Target Price")).toBeTruthy());
    fireEvent.press(screen.getByTestId("start-tracking-btn"));

    await waitFor(() => expect(http.post).toHaveBeenCalled());
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("creates a price alert from a search result", async () => {
    (http.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url === "/alerts") return { data: { alerts: [] } };
      if (url === "/likes") return { data: { page: 1, products: [], next: false } };
      if (url.startsWith("/search")) {
        return {
          data: {
            products: [
              {
                ID: "p1",
                Title: "Sneaky Shoe",
                Brand: "B",
                Price: "100",
                Currency: "USD",
                Image: "https://example.com/x.jpg",
                Category: "Footwear",
              },
            ],
          },
        };
      }
      return { data: {} };
    });

    await render(<AlertsScreen />);
    await waitFor(() => expect(screen.getByText("Price Tracker")).toBeTruthy());

    fireEvent.changeText(screen.getByTestId("alert-search-input"), "shoes");
    await waitFor(() => expect(screen.getByTestId("product-row-p1")).toBeTruthy());
    fireEvent.press(screen.getByTestId("product-row-p1"));

    await waitFor(() => expect(screen.getByText("Set Your Target Price")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("target-price-input"), "90");

    (http.post as jest.Mock).mockResolvedValue({
      data: { alert: { ID: 99, TargetPrice: 90, IsActive: true } },
    });
    fireEvent.press(screen.getByTestId("start-tracking-btn"));

    await waitFor(() => {
      expect(http.post).toHaveBeenCalledWith("/product/p1/alert", { target_price: 90 });
    });
    await waitFor(() => {
      expect(screen.getByTestId("alert-card-99")).toBeTruthy();
    });
    await waitFor(() => {
      expect(screen.getByTestId("alert-search-input")).toBeTruthy();
    });
  });
});
