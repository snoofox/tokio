import { test, expect } from "@playwright/test";

test.describe("Wardrobe Screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/auth/me", (route) =>
      route.fulfill({ status: 200, json: { user: { ID: 1, Name: "Test User" } } }),
    );
    await page.route("**/auth/refresh", (route) =>
      route.fulfill({ status: 200, json: { access: "dummy", refresh: "dummy" } }),
    );
    await page.route("**/wardrobe", (route) => {
      if (route.request().resourceType() === "document") return route.fallback();
      if (route.request().method() === "GET") {
        return route.fulfill({
          status: 200,
          json: [{ ID: 1, Title: "Vintage Jacket", Image: "wardrobe1.jpg", Category: "Tops" }],
        });
      } else if (route.request().method() === "DELETE") {
        return route.fulfill({ status: 200, json: { success: true } });
      }
      return route.fulfill({ status: 200 });
    });

    await page.route("**/auth/upload", (route) => {
      return route.fulfill({ status: 200, json: { path: "uploaded.jpg" } });
    });

    await page.goto("/spotlight/wardrobe");
  });

  test("renders wardrobe items", async ({ page }) => {
    await expect(page.getByTestId("wardrobe-skeleton")).not.toBeVisible();
    await expect(page.getByText("Vintage Jacket")).toBeVisible();
  });

  test("handles wardrobe fetch failure", async ({ page }) => {
    await page.route("**/wardrobe", (route) => {
      if (route.request().resourceType() === "document") return route.fallback();
      return route.fulfill({ status: 504, json: { error: "Timeout" } });
    });
    await page.reload();
    await expect(
      page.getByText("The server took too long to respond. Please try again."),
    ).toBeVisible();
  });

  test("handles wardrobe deletion failure gracefully", async ({ page }) => {
    page.on("dialog", (dialog) => dialog.accept());
    await page.route("**/wardrobe/1", (route) =>
      route.fulfill({ status: 500, json: { error: "Failed to delete" } }),
    );

    await page.getByTestId("delete-wardrobe-item-1").click();

    await expect(page.getByText("Failed to delete item.")).toBeVisible();
  });

  test("handles add wardrobe item missing inputs validation", async ({ page }) => {
    await page.getByTestId("add-wardrobe-btn").click();
    await page.getByText("Add to Wardrobe").click();

    await expect(page.getByText("Please provide at least an image and a title.")).toBeVisible();
  });
});
