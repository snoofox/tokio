import { test, expect } from "@playwright/test";

test.describe("Try-On Studio", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/product/1/try-on");
  });

  test("renders try-on screen", async ({ page }) => {
    await expect(page.getByText("Try-On Studio")).toBeVisible();
  });

  test("generate button is hidden without selecting a photo", async ({ page }) => {
    await expect(page.getByText("GENERATE LOOK")).not.toBeVisible();
    await expect(page.getByText("Choose your photo")).toBeVisible();
  });
});
