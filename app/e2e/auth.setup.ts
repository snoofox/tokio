import { test as setup, expect } from "@playwright/test";
import { E2E_EMAIL, E2E_PASSWORD } from "./seed";

const AUTH_STATE = "e2e/.auth/user.json";

setup("authenticate as the e2e user", async ({ page }) => {
  await page.goto("/login");
  await page.getByTestId("email-input").fill(E2E_EMAIL);
  await page.getByTestId("password-input").fill(E2E_PASSWORD);
  await page.getByTestId("login-button").click();

  await expect(page).toHaveURL(/\/home/, { timeout: 30_000 });
  await page.context().storageState({ path: AUTH_STATE });
});
