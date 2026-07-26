import React from "react";
import { render, screen, waitFor } from "@/__tests__/test-utils";

import AlertsScreen from "@/app/(app)/(tabs)/alerts";
import http from "@/libs/http";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
  delete: jest.fn(),
}));

describe("Alerts Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();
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
});
