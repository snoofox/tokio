import { test, expect } from "@playwright/test";
import { registerAndLogin } from "./utils";

test.describe("Product Interactions", () => {
  test.beforeEach(async ({ page }) => {
    await registerAndLogin(page);
  });

  test("should view product, like, and comment", async ({ page }) => {
    await expect(page.getByText("Discover")).toBeVisible();

    await page.waitForTimeout(3000);

    const firstProduct = page.locator("text=$").first();
    if (await firstProduct.isVisible()) {
      await firstProduct.click();
    }

    await expect(page.getByText("Description")).toBeVisible();
    const likeBtn = page.getByRole("button", { name: "Like product" });
    if (await likeBtn.isVisible()) {
      await likeBtn.click();
      await expect(page.getByText("favorite", { exact: true })).toBeVisible();
    }

    await page.getByPlaceholder("Add a comment...").fill("Amazing product!");
    await page.getByRole("button", { name: "Send comment" }).click();

    await expect(page.getByText("Amazing product!")).toBeVisible();
  });
});
