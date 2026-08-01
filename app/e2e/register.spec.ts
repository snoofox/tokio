import { test, expect } from "@playwright/test";

function uniqueEmail(): string {
  return `e2e-${Date.now()}@tokio.test`;
}

test.describe("Register (real backend)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("creates a brand-new account end to end", async ({ page }) => {
    const email = uniqueEmail();

    await page.goto("/register");

    await page.getByTestId("name-input").fill("E2E Newcomer");
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill("e2epassword123");
    await page.getByTestId("next-button").click();

    await expect(page.getByText("Tell us about yourself")).toBeVisible();

    await page.getByTestId("age-input").fill("25");
    await page.getByTestId("gender-female").click();
    await page.getByText("Choose your region").click();
    await page.getByText("United States", { exact: true }).last().click();

    await page.getByTestId("next-button").click();

    await expect(page.getByText("Add a photo")).toBeVisible();

    await page.getByTestId("next-button").click();
    await page.getByText("Skip", { exact: true }).last().click();

    // New accounts are unverified, so the app walks the user through email verification.
    await expect(page).toHaveURL(/\/verify/, { timeout: 30_000 });
  });
});
