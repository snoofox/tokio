import React from "react";
import { render, screen, waitFor } from "../../../../__tests__/test-utils";
import AlertsScreen from "../../../../app/(app)/(tabs)/alerts";
import http from "@/libs/http";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
  delete: jest.fn(),
}));

describe("Alerts Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders alerts", async () => {
    (http.get as jest.Mock).mockResolvedValueOnce({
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
    });

    await render(<AlertsScreen />);

    expect(screen.getByText("Price Tracker")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("Tracked Product")).toBeTruthy();
    });
  });
});
