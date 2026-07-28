import { test, expect } from "@playwright/test";

test.describe("Profile Screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/auth/me", (route) => {
      if (route.request().method() === "PUT") {
        return route.fulfill({
          status: 200,
          json: { Name: "Test User", Email: "test@example.com", Notify: false },
        });
      } else if (route.request().method() === "DELETE") {
        return route.fulfill({ status: 200, json: { success: true } });
      }
      return route.fulfill({
        status: 200,
        json: {
          ID: "1",
          Name: "Test User",
          Email: "test@example.com",
          Notify: true,
          Stats: { likes: 42, comments: 7 },
        },
      });
    });

    await page.goto("/profile");
  });

  test("renders user details and stats", async ({ page }) => {
    await expect(page.getByText("Test User")).toBeVisible();
    await expect(page.getByText("test@example.com")).toBeVisible();
    await expect(page.getByText("42")).toBeVisible();
    await expect(page.getByText("7")).toBeVisible();
  });

  test("toggles notification preference", async ({ page }) => {
    const notificationsMenu = page.getByTestId("menu-notifications");
    await notificationsMenu.click();
    await expect(page.getByText("Notifications")).toBeVisible();
  });

  test("handles account deletion flow", async ({ page }) => {
    await page.getByTestId("menu-delete-account").click();
    await expect(page.getByText("Delete your account?")).toBeVisible();

    const deleteBtn = page.getByTestId("delete-account-confirm-btn");
    await expect(deleteBtn).toBeDisabled();

    await page.getByTestId("delete-account-input").fill("delete my account");
    await expect(deleteBtn).toBeEnabled();

    await deleteBtn.click();

    await expect(page).toHaveURL(/.*\/login.*/);
  });

  test("handles notification toggle failure", async ({ page }) => {
    await page.route("**/auth/me", (route) => {
      if (route.request().method() === "PUT") {
        return route.fulfill({ status: 500, json: { error: "Failed to update preferences" } });
      }
      return route.fulfill({
        status: 200,
        json: { ID: "1", Name: "Test User", Email: "test@example.com", Notify: true },
      });
    });

    await page.getByTestId("menu-notifications").click();
    await expect(page.getByText("Failed to update preferences")).toBeVisible();
  });

  test("handles account deletion failure", async ({ page }) => {
    await page.route("**/auth/me", (route) => {
      if (route.request().method() === "DELETE") {
        return route.fulfill({ status: 500, json: { error: "Deletion prevented" } });
      }
      return route.fulfill({
        status: 200,
        json: { ID: "1", Name: "Test User", Email: "test@example.com", Notify: true },
      });
    });

    await page.getByTestId("menu-delete-account").click();
    await page.getByTestId("delete-account-input").fill("delete my account");
    await page.getByTestId("delete-account-confirm-btn").click();

    await expect(page.getByText("Deletion prevented")).toBeVisible();
  });

  test("handles logout flow and redirects", async ({ page }) => {
    let logoutCalled = false;
    await page.route("**/auth/logout", async (route) => {
      logoutCalled = true;
      await route.fulfill({ status: 200, json: { success: true } });
    });

    await page.getByTestId("menu-logout").click();

    await expect(page).toHaveURL(/.*\/login.*/);
    expect(logoutCalled).toBe(true);
  });
});
