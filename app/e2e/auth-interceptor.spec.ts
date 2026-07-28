import { test, expect } from "@playwright/test";

test.describe("Authentication Interceptor & Error Handling", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/home");
  });

  test("successfully refreshes token on 401 and retries original request", async ({ page }) => {
    let feedRequestCount = 0;
    let refreshRequestCount = 0;

    await page.route("**/feed*", async (route) => {
      feedRequestCount++;
      if (feedRequestCount === 1) {
        await route.fulfill({
          status: 401,
          json: { error: "invalid_token" },
          headers: { "WWW-Authenticate": 'Bearer error="invalid_token"' },
        });
      } else {
        await route.fulfill({
          status: 200,
          json: {
            products: [
              {
                ID: 1,
                Title: "Retry Product",
                Price: "10.00",
                Currency: "USD",
                Image: "https://example.com/1.jpg",
              },
            ],
            next: false,
          },
        });
      }
    });

    await page.route("**/auth/refresh", async (route) => {
      refreshRequestCount++;
      await route.fulfill({
        status: 200,
        json: { access: "new_access_token", refresh: "new_refresh_token" },
      });
    });

    await expect(page.getByText("Retry Product")).toBeVisible();

    expect(feedRequestCount).toBe(2);
    expect(refreshRequestCount).toBe(1);
  });

  test("logs out user and redirects to login if refresh fails", async ({ page }) => {
    await page.route("**/feed*", (route) => route.fulfill({ status: 401 }));
    await page.route("**/auth/refresh", (route) => route.fulfill({ status: 401 }));

    await expect(page).toHaveURL(/.*\/login/);
    await expect(page.getByText("Welcome back")).toBeVisible();
  });

  test("triggers token refresh on 403 insufficient_scope for unverified emails", async ({
    page,
  }) => {
    let refreshTriggered = false;

    await page.route("**/feed*", async (route) => {
      await route.fulfill({
        status: 403,
        json: { error: "email not verified" },
        headers: { "WWW-Authenticate": 'Bearer error="insufficient_scope"' },
      });
    });

    await page.route("**/auth/refresh", async (route) => {
      refreshTriggered = true;
      await route.fulfill({ status: 200, json: { access: "new", refresh: "new" } });
    });

    await page.waitForTimeout(1000);
    expect(refreshTriggered).toBe(true);
  });

  test("gracefully ignores 500 errors on refresh and does NOT logout", async ({ page }) => {
    await page.route("**/feed*", (route) => route.fulfill({ status: 401 }));
    await page.route("**/auth/refresh", (route) => route.fulfill({ status: 500 }));

    await page.waitForTimeout(1500);

    await expect(page).not.toHaveURL(/.*\/login/);
  });

  test("triggers paywall emitter on 402 Payment Required", async ({ page }) => {
    await page.route("**/feed*", async (route) => {
      await route.fulfill({
        status: 402,
        json: { error: "payment required" },
      });
    });

    await expect(page.getByText(/upgrade|premium|credits/i).first()).toBeVisible({ timeout: 5000 });
  });

  test("redirects to login when token is completely invalid", async ({ page }) => {
    await page.goto("/");

    await page.evaluate(() => {
      localStorage.setItem("access_token", "this_is_not_a_jwt");
    });

    await page.reload();

    await page.waitForURL("**/login");
  });

  test("redirects to login when token signature is corrupt", async ({ page }) => {
    await page.goto("/");

    const validHeader = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const validPayload = btoa(
      JSON.stringify({ sub: "123", exp: Math.floor(Date.now() / 1000) + 3600 }),
    );
    const corruptToken = `${validHeader}.${validPayload}.corrupt_signature`;

    await page.evaluate((token) => {
      localStorage.setItem("access_token", token);
    }, corruptToken);

    await page.reload();

    await page.waitForURL("**/login");
  });
});
