import { test, expect } from "@playwright/test";

test.describe("Home (Feed) Screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/home");
  });

  test("renders skeleton while loading", async ({ page }) => {
    await page.route("**/feed*", () => new Promise(() => {}));

    await expect(page.getByTestId("home-skeleton")).toBeVisible();
  });

  test("renders products and tabs correctly", async ({ page }) => {
    await page.route("**/feed*", (route) =>
      route.fulfill({
        status: 200,
        json: {
          next: false,
          page: 1,
          products: [
            {
              ID: "1",
              Title: "Cool T-Shirt",
              Brand: "Nike",
              Currency: "USD",
              Price: "25.00",
              Category: "Tops",
            },
            {
              ID: "2",
              Title: "Awesome Sneakers",
              Brand: "Adidas",
              Currency: "USD",
              Price: "90.00",
              Category: "Footwear",
            },
          ],
        },
      }),
    );

    await expect(page.getByTestId("product-card-1")).toBeVisible();
    await expect(page.getByText("Cool T-Shirt")).toBeVisible();
    await expect(page.getByTestId("product-card-2")).toBeVisible();

    await page.getByTestId("tab-sale").click();
    await expect(page).toHaveURL(/.*sale=true.*/);
  });

  test("handles empty state and clear filters", async ({ page }) => {
    await page.route("**/feed*", (route) =>
      route.fulfill({
        status: 200,
        json: { next: false, page: 1, products: [] },
      }),
    );

    await expect(page.getByText("No results")).toBeVisible();
    await expect(page.getByText("Try clearing a filter.")).toBeVisible();

    await page.getByTestId("clear-filters-btn").click();
    await expect(page).not.toHaveURL(/.*sale=true.*/);
  });

  test("handles network failure", async ({ page }) => {
    await page.route("**/feed*", (route) =>
      route.fulfill({
        status: 500,
        json: { error: "Internal Server Error" },
      }),
    );

    await expect(page.getByText("No results")).toBeVisible();
  });

  test("loads next page on scroll (pagination)", async ({ page }) => {
    await page.route("**/feed*", async (route) => {
      const url = new URL(route.request().url());
      const pageNum = url.searchParams.get("page") || "1";

      if (pageNum === "1") {
        await route.fulfill({
          status: 200,
          json: {
            next: true,
            page: 1,
            products: [
              {
                ID: "1",
                Title: "Item 1",
                Brand: "Nike",
                Currency: "USD",
                Price: "25.00",
                Category: "Tops",
              },
            ],
          },
        });
      } else {
        await route.fulfill({
          status: 200,
          json: {
            next: false,
            page: 2,
            products: [
              {
                ID: "2",
                Title: "Item 2",
                Brand: "Adidas",
                Currency: "USD",
                Price: "90.00",
                Category: "Footwear",
              },
            ],
          },
        });
      }
    });

    await expect(page.getByText("Item 1")).toBeVisible();

    await page.mouse.wheel(0, 5000);

    await expect(page.getByText("Item 2")).toBeVisible();
  });

  test("double tap likes a product", async ({ page }) => {
    let likeRequestMade = false;
    await page.route("**/event", (route) => {
      if (route.request().method() === "POST") {
        likeRequestMade = true;
      }
      return route.fulfill({ status: 200, json: { success: true } });
    });

    await page.route("**/feed*", (route) =>
      route.fulfill({
        status: 200,
        json: {
          next: false,
          page: 1,
          products: [{ ID: "1", Title: "Item 1", Brand: "B", Currency: "USD", Price: "1" }],
        },
      }),
    );

    await expect(page.getByTestId("product-card-1")).toBeVisible();

    await page.getByTestId("product-card-1").dblclick();

    await page.waitForTimeout(500);
    expect(likeRequestMade).toBe(true);
  });

  test("double tap like handles server error", async ({ page }) => {
    await page.route("**/event", (route) => route.fulfill({ status: 500, json: {} }));

    await page.route("**/feed*", (route) =>
      route.fulfill({
        status: 200,
        json: {
          next: false,
          page: 1,
          products: [{ ID: "1", Title: "Item 1", Brand: "B", Currency: "USD", Price: "1" }],
        },
      }),
    );

    await page.getByTestId("product-card-1").dblclick();

    await expect(page.getByText("Couldn't like this. Try again.")).toBeVisible();
  });

  test("navigates to product detail on tap", async ({ page }) => {
    await page.route("**/feed*", (route) =>
      route.fulfill({
        status: 200,
        json: {
          next: false,
          page: 1,
          products: [{ ID: "1", Title: "Nav Item", Brand: "B", Currency: "USD", Price: "1" }],
        },
      }),
    );

    await page.getByTestId("product-card-1").click();

    await expect(page).toHaveURL(/.*\/product\/1.*/);
  });

  test("handles pagination failure gracefully", async ({ page }) => {
    await page.route("**/feed*", async (route) => {
      const url = new URL(route.request().url());
      const pageNum = url.searchParams.get("page") || "1";

      if (pageNum === "1") {
        await route.fulfill({
          status: 200,
          json: {
            next: true,
            page: 1,
            products: [
              {
                ID: "1",
                Title: "Item 1",
                Brand: "Nike",
                Currency: "USD",
                Price: "25.00",
                Category: "Tops",
              },
            ],
          },
        });
      } else {
        await route.fulfill({ status: 500 });
      }
    });

    await expect(page.getByText("Item 1")).toBeVisible();

    await page.mouse.wheel(0, 5000);

    await page.waitForTimeout(500);

    await expect(page.getByText("Item 1")).toBeVisible();
    await expect(page.getByText("Item 2")).not.toBeVisible();
  });
});
