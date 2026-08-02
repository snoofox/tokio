import React from "react";
import { render, screen, waitFor, fireEvent } from "@/__tests__/test-utils";
import { Platform } from "react-native";

import WalletScreen from "@/app/(app)/wallet";
import http from "@/libs/http";

jest.mock("@/libs/http", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock("@/libs/iap", () => ({
  useIAP: jest.fn(),
}));

jest.mock("expo-constants", () => ({
  expoConfig: {
    android: {
      package: "com.test.app",
    },
  },
}));

describe("Wallet Screen", () => {
  const { useIAP } = require("@/libs/iap") as { useIAP: jest.Mock };
  const finishTransaction = jest.fn();
  const fetchProducts = jest.fn();
  let onPurchaseSuccess:
    | ((p: { transactionId?: string; purchaseToken?: string }) => Promise<void>)
    | undefined;

  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof http !== "undefined" && http.get) (http.get as jest.Mock).mockReset();
    if (typeof http !== "undefined" && http.post) (http.post as jest.Mock).mockReset();

    const requestPurchase = async () => {
      await new Promise((r) => setTimeout(r, 0));
      await onPurchaseSuccess?.({ transactionId: "tx123", purchaseToken: "purchtok" });
    };
    useIAP.mockImplementation((opts: { onPurchaseSuccess?: typeof onPurchaseSuccess }) => {
      onPurchaseSuccess = opts.onPurchaseSuccess;
      return {
        connected: true,
        products: [],
        subscriptions: [],
        getProducts: jest.fn(),
        fetchProducts,
        finishTransaction,
        requestPurchase,
      };
    });
  });

  it("a successful IAP purchase posts /credits/purchase with the right platform", async () => {
    (http.post as jest.Mock).mockResolvedValue({ data: {} });
    (http.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url.startsWith("/credits/packs")) {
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
      return {
        data: { balance: 250, transactions: [], total_spent: 0, total_energy: 0, has_next: false },
      };
    });

    await render(<WalletScreen />);

    await waitFor(() => {
      expect(screen.getByText("Starter Pack")).toBeTruthy();
    });
    fireEvent.press(screen.getByText("$5.99"));

    await waitFor(() => {
      expect(http.post).toHaveBeenCalledWith("/credits/purchase", {
        platform: Platform.OS === "ios" ? "apple" : "google",
        transaction_id: "tx123",
        pack_id: 1,
        purchase_token: "purchtok",
        package_name: "com.test.app",
      });
    });
    expect(finishTransaction).toHaveBeenCalled();
  });

  it("renders wallet balance, packs, and transactions", async () => {
    (http.get as jest.Mock).mockImplementation(async (url: string) => {
      if (url.startsWith("/credits/packs")) {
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
      if (url.startsWith("/credits")) {
        return {
          data: {
            balance: 250,
            total_spent: 100,
            total_energy: 20,
            has_next: false,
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
  it("gracefully handles rate limit (429) by showing empty states", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 429, data: { error: "Too Many Requests" } },
    });
    await render(<WalletScreen />);
    await waitFor(() => {
      expect(screen.getAllByText("0")).toBeTruthy();
      expect(screen.getByText("No transactions yet.")).toBeTruthy();
    });
  });

  it("gracefully handles timeout (504) by showing empty states", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 504 },
    });
    await render(<WalletScreen />);
    await waitFor(() => {
      expect(screen.getAllByText("0")).toBeTruthy();
      expect(screen.getByText("No transactions yet.")).toBeTruthy();
    });
  });

  it("gracefully handles unauthorized (401) by showing empty states", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 401 },
    });
    await render(<WalletScreen />);
    await waitFor(() => {
      expect(screen.getAllByText("0")).toBeTruthy();
      expect(screen.getByText("No transactions yet.")).toBeTruthy();
    });
  });

  it("gracefully handles forbidden (403) by showing empty states", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 403 },
    });
    await render(<WalletScreen />);
    await waitFor(() => {
      expect(screen.getAllByText("0")).toBeTruthy();
      expect(screen.getByText("No transactions yet.")).toBeTruthy();
    });
  });

  it("gracefully handles not found (404) by showing empty states", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 404 },
    });
    await render(<WalletScreen />);
    await waitFor(() => {
      expect(screen.getAllByText("0")).toBeTruthy();
      expect(screen.getByText("No transactions yet.")).toBeTruthy();
    });
  });

  it("gracefully handles server error (500) by showing empty states", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
      response: { status: 500 },
    });
    await render(<WalletScreen />);
    await waitFor(() => {
      expect(screen.getAllByText("0")).toBeTruthy();
      expect(screen.getByText("No transactions yet.")).toBeTruthy();
    });
  });

  it("gracefully handles network error by showing empty states", async () => {
    (http.get as jest.Mock).mockRejectedValue({
      isAxiosError: true,
    });
    await render(<WalletScreen />);
    await waitFor(() => {
      expect(screen.getAllByText("0")).toBeTruthy();
      expect(screen.getByText("No transactions yet.")).toBeTruthy();
    });
  });
});
