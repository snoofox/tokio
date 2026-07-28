import { test, expect } from "@playwright/test";

test.describe("Price History Screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/product/1/price-history", (route) => {
      return route.fulfill({
        status: 200,
        json: [
          { ID: 1, Price: 100, Date: new Date().toISOString() },
          { ID: 2, Price: 90, Date: new Date().toISOString() },
        ],
      });
    });

    await page.goto("/product/1/history");
  });

  test("renders price history", async ({ page }) => {
    await expect(page.getByText("Price History")).toBeVisible();
  });

  test("handles price history network failure", async ({ page }) => {
    await page.route("**/product/1/price-history", (route) =>
      route.fulfill({ status: 500, json: { error: "History failed to load" } }),
    );
    await page.reload();
    await expect(page.getByText("History failed to load")).toBeVisible();
  });

  test("handles alert creation failure gracefully", async ({ page }) => {
    await page.route("**/product/1/alert", (route) => {
      if (route.request().method() === "POST") {
        return route.fulfill({ status: 500, json: { error: "Failed to create alert" } });
      }
      return route.fulfill({ status: 200, json: { alert: null } });
    });

    await page.getByText("Track This Price").click();
    await page.getByPlaceholder("Target price").fill("50");
    await page.getByText("Start Tracking").click();

    await expect(page.getByText("Failed to create alert")).toBeVisible();
  });

  test("handles alert deletion failure gracefully", async ({ page }) => {
    await page.route("**/product/1/alert", (route) => {
      return route.fulfill({
        status: 200,
        json: { alert: { ID: 99, TargetPrice: 50, IsActive: true } },
      });
    });
    await page.route("**/alerts/99", (route) =>
      route.fulfill({ status: 504, json: { error: "Network dropped" } }),
    );

    await page.reload();

    await page.getByText("delete-outline").first().click();
    await expect(page.getByText("Network dropped")).toBeVisible();
  });
});
