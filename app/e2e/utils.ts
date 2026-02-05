import { Page, expect } from "@playwright/test";

export const registerAndLogin = async (page: Page) => {
  const timestamp = Date.now();
  const user = {
    name: `Test User ${timestamp}`,
    email: `test_${timestamp}@example.com`,
    password: "password123",
    age: "25",
    gender: "male",
  };

  await page.goto("/register");
  await expect(page.getByText("Create an account")).toBeVisible({
    timeout: 10000,
  });

  await page.getByLabel("Full Name").first().fill(user.name);
  await page.getByLabel("Email").first().fill(user.email);
  await page.getByLabel("Password").first().fill(user.password);
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByText("Tell us about yourself")).toBeVisible({
    timeout: 10000,
  });
  await page.getByLabel("Age").first().fill(user.age);
  await page.getByText(/^Male$/i).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByText("Add your photos")).toBeVisible({
    timeout: 10000,
  });

  const VALID_PNG_BUFFER = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  );

  const fileChooserPromise = page.waitForEvent("filechooser");
  await page.getByTestId("add-photo-button").click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: VALID_PNG_BUFFER,
  });

  await page.waitForTimeout(5000);

  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByText("Your style preferences")).toBeVisible({
    timeout: 10000,
  });
  await page.getByLabel("Preferences").first().fill("E2E Testing");
  await page.getByRole("button", { name: "Complete", exact: true }).click();

  // Wait for Home
  await expect(page.getByText("Discover")).toBeVisible({ timeout: 15000 });

  return user;
};
