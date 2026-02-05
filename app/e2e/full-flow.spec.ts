import { test, expect } from '@playwright/test';

test.describe('App Full Flow', () => {
  const timestamp = Date.now();
  const testUser = {
    name: `Test User ${timestamp}`,
    email: `test_${timestamp}@example.com`,
    password: 'password123',
    age: '25',
    gender: 'male',
    pref: 'I like casual streetwear'
  };

  const VALID_PNG_BUFFER = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64'
  );

  test('should complete full user onboarding and navigate app', async ({ page }) => {
    await page.goto('/');

    await page.getByText('Sign Up').click();
    await expect(page.getByText('Create an account')).toBeVisible({ timeout: 10000 });

    // Wait for form to be ready
    await expect(page.getByLabel('Full Name').first()).toBeVisible({ timeout: 10000 });
    await page.getByLabel('Full Name').first().fill(testUser.name);

    // Click and fill email
    await page.getByLabel('Email').first().fill(testUser.email);

    await page.getByLabel('Password').first().fill(testUser.password);
    await page.getByRole('button', { name: 'Next', exact: true }).click();

    await expect(page.getByText('Tell us about yourself')).toBeVisible({ timeout: 10000 });
    await page.getByLabel('Age').first().fill(testUser.age);
    await page.getByText(/^Male$/i).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();

    await expect(page.getByText('Add your photos')).toBeVisible();

    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByTestId('add-photo-button').click();
    const fileChooser = await fileChooserPromise;

    await fileChooser.setFiles({
      name: 'test.png',
      mimeType: 'image/png',
      buffer: VALID_PNG_BUFFER,
    });

    await page.waitForTimeout(2000);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('Your style preferences')).toBeVisible({ timeout: 10000 });
    await page.getByLabel('Preferences').first().fill(testUser.pref);
    await page.getByRole('button', { name: 'Complete', exact: true }).click();

    await expect(page.getByText('Discover')).toBeVisible({ timeout: 15000 });

    await page.getByText('Search', { exact: true }).last().click();
    await expect(page.getByPlaceholder('What are you looking for?')).toBeVisible();

    await page.getByText('Spotlight', { exact: true }).last().click();
    await expect(page.getByText('Hi! I\'m Tokio')).toBeVisible();

    await page.getByText('Wardrobe', { exact: true }).last().click();
    await expect(page.getByText('Wardrobe', { exact: true })).toBeVisible();

    await page.getByText('Profile', { exact: true }).last().click();
    await expect(page.getByText(testUser.name)).toBeVisible();
  });
});
