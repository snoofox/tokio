import { test, expect } from "@playwright/test";

test.describe("Login Screen", () => {
  test("renders and validates empty submission", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByText("Welcome back")).toBeVisible();

    await page.getByTestId("login-button").click();

    await expect(page.getByText("Invalid email address")).toBeVisible();
    await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();
  });

  test("allows filling credentials", async ({ page }) => {
    await page.goto("/login");

    const emailInput = page.getByTestId("email-input");
    const passwordInput = page.getByTestId("password-input");

    await emailInput.fill("test@example.com");
    await passwordInput.fill("password123");

    await expect(emailInput).toHaveValue("test@example.com");
    await expect(passwordInput).toHaveValue("password123");
  });
});
