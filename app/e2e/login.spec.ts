import { test, expect } from "@playwright/test";
import { E2E_EMAIL, E2E_PASSWORD } from "./seed";

test.describe("Login (real backend)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("rejects invalid credentials", async ({ page }) => {
    await page.goto("/login");
    await page.getByTestId("email-input").fill(E2E_EMAIL);
    await page.getByTestId("password-input").fill("definitely-wrong-password");
    await page.getByTestId("login-button").click();

    await expect(page.getByText("invalid credentials")).toBeVisible();
  });

  test("logs in and lands on the feed", async ({ page }) => {
    await page.goto("/login");
    await page.getByTestId("email-input").fill(E2E_EMAIL);
    await page.getByTestId("password-input").fill(E2E_PASSWORD);
    await page.getByTestId("login-button").click();

    await expect(page).toHaveURL(/\/home/, { timeout: 30_000 });
  });
});
