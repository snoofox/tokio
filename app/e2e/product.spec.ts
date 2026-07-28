import { test, expect } from "@playwright/test";

test.describe("Product Detail Screen", () => {
  test.beforeEach(async ({ page }) => {
    page.on("pageerror", (err) => console.log("PAGE ERROR:", err));
    await page.route("**/auth/me", (route) =>
      route.fulfill({ status: 200, json: { user: { ID: 1, Name: "Test User" } } }),
    );
    await page.route("**/auth/refresh", (route) =>
      route.fulfill({ status: 200, json: { access: "dummy", refresh: "dummy" } }),
    );
    await page.route("**/similar*", (route) =>
      route.fulfill({ status: 200, json: { products: [] } }),
    );
  });

  test("handles 404 Not Found error gracefully", async ({ page }) => {
    await page.route("**/product/999", (route) => {
      if (route.request().resourceType() === "document") return route.fallback();
      return route.fulfill({ status: 404, json: { error: "Product not found" } });
    });

    await page.goto("/product/999");

    await expect(page.getByText("The page you're looking for doesn't exist.")).toBeVisible({
      timeout: 10000,
    });
  });

  test("handles malformed product payload without crashing", async ({ page }) => {
    await page.route("**/product/1*", (route) => {
      const url = route.request().url();
      if (route.request().resourceType() === "document") return route.fallback();
      if (url.includes("/similar")) {
        return route.fulfill({ status: 200, json: { products: [], next: false } });
      }
      if (url.includes("/comments")) {
        return route.fulfill({ status: 200, json: { comments: [], total: 0, next: false } });
      }
      return route.fulfill({
        status: 200,
        json: { product: "this_is_a_string_not_an_object" },
      });
    });

    await page.goto("/product/1");

    await expect(page.getByText("Ask AI")).toBeVisible();
  });

  test("handles similar items fetch failure", async ({ page }) => {
    await page.route("**/product/1", (route) => {
      if (route.request().resourceType() === "document") return route.fallback();
      return route.fulfill({
        status: 200,
        json: {
          product: { ID: 1, Title: "Normal Product", Price: 10, Images: ["img.jpg"] },
          user_action: null,
        },
      });
    });

    await page.route("**/product/1/similar?*", (route) => route.fulfill({ status: 500 }));

    await page.goto("/product/1");

    await expect(page.getByText("Normal Product")).toBeVisible();
  });
});
