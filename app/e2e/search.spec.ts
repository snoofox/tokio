import { test, expect } from "@playwright/test";
import { registerAndLogin } from "./utils";

test.describe("Search Functionality", () => {
  test.beforeEach(async ({ page }) => {
    await registerAndLogin(page);
  });

  test("should search and filter products", async ({ page }) => {
    await page.getByText("Search", { exact: true }).last().click();
    await expect(
      page.getByPlaceholder("What are you looking for?"),
    ).toBeVisible();

    const searchInput = page.getByPlaceholder("What are you looking for?");
    await searchInput.fill("Dress");
    await searchInput.press("Enter");

    await page.waitForTimeout(2000);

    await page.getByRole("button", { name: "Filter results" }).click();

    await expect(page.getByText("Refine Results")).toBeVisible();

    await page.getByText("Under $50").click();

    await page.getByText("Apply").click();

    await expect(page.getByText("Refine Results")).not.toBeVisible();
  });
});
