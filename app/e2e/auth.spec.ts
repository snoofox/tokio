import { test, expect } from "@playwright/test";

test.describe("Authentication Flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("should redirect to login page when unauthenticated", async ({
    page,
  }) => {
    await page.waitForURL("**/login", { timeout: 10000 });
    await expect(page.getByText("Welcome back").first()).toBeVisible();
    await expect(page.getByPlaceholder("hello@example.com")).toBeVisible();
  });

  test("should show validation error for empty login", async ({ page }) => {
    const signInButton = page.getByRole("button", { name: "Sign In", exact: true });
    await signInButton.click();

    await expect(page.getByText("Invalid email address")).toBeVisible();
  });

  test("should navigate to registration and back", async ({ page }) => {
    await page.getByRole("button", { name: "Sign Up", exact: true }).click();

    await expect(page.getByText("Create an account")).toBeVisible();
    await expect(
      page.getByText("Let's start with your basic information"),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL("**/login", { timeout: 10000 });
    await page.waitForTimeout(2000); // Wait for animation
    await expect(page.getByText("Welcome back").first()).toBeVisible({ timeout: 10000 });
  });
});
