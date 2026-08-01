import { test, expect } from "@playwright/test";

test.describe("Browse (real backend)", () => {
  test("home feed shows real products", async ({ page }) => {
    await page.goto("/home");

    await expect(page.getByTestId("home-skeleton")).not.toBeVisible();

    const firstCard = page.locator('[data-testid^="product-card-"]').first();
    await expect(firstCard).toBeVisible({ timeout: 30_000 });
  });

  test("opens a product detail page from the feed", async ({ page }) => {
    await page.goto("/home");

    const firstCard = page.locator('[data-testid^="product-card-"]').first();
    await expect(firstCard).toBeVisible({ timeout: 30_000 });
    await firstCard.click();

    await expect(page).toHaveURL(/\/product\/.+/, { timeout: 30_000 });
    await expect(page.getByText("Ask AI")).toBeVisible();
  });

  test("searches for real results", async ({ page }) => {
    await page.goto("/search");

    const searchInput = page.getByTestId("search-input");
    await searchInput.fill("nike");
    await searchInput.press("Enter");

    await expect(page).toHaveURL(/q=nike/);

    await expect(page.locator('[data-testid^="product-card-"]').first()).toBeVisible({
      timeout: 30_000,
    });
  });
});
