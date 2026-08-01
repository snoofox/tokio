import { test, expect } from "@playwright/test";
import { E2E_EMAIL, E2E_NAME } from "./seed";

test.describe("Profile (real backend)", () => {
  test("renders the authenticated user's details", async ({ page }) => {
    await page.goto("/profile");

    await expect(page.getByText(E2E_NAME)).toBeVisible();
    await expect(page.getByText(E2E_EMAIL)).toBeVisible();
  });
});
