import { test, expect } from "@playwright/test";

test.describe("Wallet Screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/credits/packs", (route) => {
      return route.fulfill({
        status: 200,
        json: [
          {
            ID: 1,
            Name: "Starter Pack",
            Credits: 100,
            Price: 4.99,
            Currency: "USD",
            AppleID: "com.tokio.starter",
            GoogleID: "com.tokio.starter",
          },
        ],
      });
    });
  });

  test("handles balance fetch failure gracefully", async ({ page }) => {
    await page.route("**/credits?*", (route) =>
      route.fulfill({ status: 500, json: { error: "Internal Server Error" } }),
    );

    await page.goto("/wallet");

    await expect(page.getByText("0")).toBeVisible();

    await page.getByText("View Transaction History").click();
    await expect(page.getByText("No transactions yet.")).toBeVisible();
  });

  test("renders empty transaction history correctly", async ({ page }) => {
    await page.route("**/credits?*", (route) => {
      return route.fulfill({
        status: 200,
        json: {
          balance: 500.5,
          total_spent: 100,
          total_energy: 50,
          transactions: [],
          has_next: false,
        },
      });
    });

    await page.goto("/wallet");

    await expect(page.getByText("500")).toBeVisible();
    await page.getByText("View Transaction History").click();

    await expect(page.getByText("No transactions yet.")).toBeVisible();
  });

  test("handles missing pack platform ID gracefully", async ({ page }) => {
    await page.route("**/credits/packs", (route) => {
      return route.fulfill({
        status: 200,
        json: [
          {
            ID: 1,
            Name: "Starter Pack",
            Credits: 100,
            Price: 4.99,
            Currency: "USD",
            AppleID: null,
            GoogleID: null,
          },
        ],
      });
    });

    await page.goto("/wallet");

    await page.getByText("$4.99").click();

    await expect(page.getByText("This pack isn't available on your device.")).toBeVisible();
  });
});
