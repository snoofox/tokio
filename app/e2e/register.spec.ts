import { test, expect } from "@playwright/test";

test.describe("Register Screen", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page }) => {
    await page.goto("/register");
  });

  test("validates step 1 inputs correctly", async ({ page }) => {
    await page.getByTestId("next-button").click();
    await expect(page.getByText("Name must be at least 2 characters")).toBeVisible();
    await expect(page.getByText("Invalid email address")).toBeVisible();
    await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();

    await page.getByTestId("name-input").fill("A");
    await page.getByTestId("email-input").fill("not-an-email");
    await page.getByTestId("password-input").fill("short");

    await page.getByTestId("next-button").click();

    await expect(page.getByText("Name must be at least 2 characters")).toBeVisible();
    await expect(page.getByText("Invalid email address")).toBeVisible();
    await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();
  });

  test("handles successful step 1 and validates step 2", async ({ page }) => {
    await page.route("**/regions", (route) =>
      route.fulfill({
        status: 200,
        json: [{ Code: "US", Name: "United States" }],
      }),
    );

    await page.getByTestId("name-input").fill("Jamie");
    await page.getByTestId("email-input").fill("jamie@example.com");
    await page.getByTestId("password-input").fill("securepassword");
    await page.getByTestId("next-button").click();

    await expect(page.getByText("Tell us about yourself")).toBeVisible();

    await page.getByTestId("next-button").click();
    await expect(page.getByText("Age is required")).toBeVisible();
    await expect(page.getByText("Gender is required")).toBeVisible();
    await expect(page.getByText("Currency is required")).toBeVisible();

    await page.getByTestId("age-input").fill("5");
    await page.getByTestId("next-button").click();
    await expect(page.getByText("You must be at least 13 years old")).toBeVisible();
  });

  test("handles server registration failure", async ({ page }) => {
    await page.route("**/regions", (route) =>
      route.fulfill({
        status: 200,
        json: [{ Code: "US", Name: "United States" }],
      }),
    );

    await page.getByTestId("name-input").fill("Jamie");
    await page.getByTestId("email-input").fill("jamie@example.com");
    await page.getByTestId("password-input").fill("securepassword");
    await page.getByTestId("next-button").click();

    await page.getByTestId("age-input").fill("25");
    await page.getByTestId("gender-male").click();

    await page.route("**/auth/register", (route) =>
      route.fulfill({
        status: 400,
        json: { error: "Email already exists" },
      }),
    );
  });

  test("handles network timeout failure during registration", async ({ page }) => {
    await page.route("**/regions", (route) =>
      route.fulfill({
        status: 200,
        json: [{ Code: "US", Name: "United States" }],
      }),
    );

    await page.getByTestId("name-input").fill("Jamie");
    await page.getByTestId("email-input").fill("jamie@example.com");
    await page.getByTestId("password-input").fill("securepassword");
    await page.getByTestId("next-button").click();

    await page.getByTestId("age-input").fill("25");
    await page.getByTestId("gender-male").click();

    await page.route("**/auth/register", (route) =>
      route.fulfill({
        status: 504,
        json: { error: "Gateway Timeout" },
      }),
    );

    await page.getByTestId("next-button").click();
    await expect(page.getByText("Gateway Timeout")).toBeVisible();
  });
});
