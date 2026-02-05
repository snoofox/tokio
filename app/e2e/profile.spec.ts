import { test, expect } from "@playwright/test";
import { registerAndLogin } from "./utils";

test.describe("Profile & Settings", () => {
  let userName: string;

  test.beforeEach(async ({ page }) => {
    const user = await registerAndLogin(page);
    userName = user.name;
  });

  test("should update profile info and toggle dark mode", async ({ page }) => {
    await page.getByText("Profile", { exact: true }).last().click();
    await expect(page.getByText(userName)).toBeVisible();

    await page.getByText("Personal Information").click();
    await expect(page.getByText("Update your information")).toBeVisible();

    const newName = "Updated User";
    await page.locator(`input[value="${userName}"]`).fill(newName);
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();

    await page.waitForTimeout(1000);

    await page.goBack();
    await page.waitForTimeout(500);

    await expect(page.getByText(newName)).toBeVisible({ timeout: 10000 });

    const darkModeSwitch = page.getByRole("switch").first();
    if (await darkModeSwitch.isVisible()) {
      await darkModeSwitch.click();
      await expect(darkModeSwitch).toBeChecked();
    }
  });
});
