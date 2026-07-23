import React from "react";
import { render, screen, waitFor } from "../../../__tests__/test-utils";
import WalletScreen from "../../../app/(app)/wallet";
import http from "@/libs/http";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock("expo-constants", () => ({
  expoConfig: {
    android: {
      package: "com.test.app",
    },
  },
}));

describe("Wallet Screen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders wallet balance, packs, and transactions", async () => {
    (http.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url === "/credits/packs") {
        return {
          data: [
            {
              ID: 1,
              Credits: 100,
              Name: "Starter Pack",
              Price: 5.99,
              Currency: "USD",
              AppleID: "com.test.pack1",
              GoogleID: "com.test.pack1",
            },
          ],
        };
      }
      if (url === "/credits") {
        return {
          data: {
            balance: 250,
            transactions: [
              {
                ID: 1,
                Kind: "purchase",
                Delta: 100,
                CreatedAt: new Date().toISOString(),
              },
            ],
          },
        };
      }
      return { data: {} };
    });

    await render(<WalletScreen />);

    await waitFor(() => {
      expect(screen.getByText("250")).toBeTruthy();
      expect(screen.getByText("100 Credits")).toBeTruthy();
      expect(screen.getByText("Starter Pack")).toBeTruthy();
      expect(screen.getByText("purchase")).toBeTruthy();
      expect(screen.getByText("+100")).toBeTruthy();
    });
  });
});
