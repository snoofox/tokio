import { test, expect } from "@playwright/test";

test.describe("Search Screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/search");
  });

  test("renders initial empty state before searching", async ({ page }) => {
    await expect(page.getByText("Find your next look")).toBeVisible();
    await expect(page.getByText("Search for specific items or brands.")).toBeVisible();
  });

  test("executes search query and renders results", async ({ page }) => {
    await page.route("**/search?sort=relevance&q=shoes*", (route) =>
      route.fulfill({
        status: 200,
        json: {
          next: false,
          products: [
            {
              ID: 1,
              Title: "Cool Shoes",
              Brand: "Nike",
              Price: "120.00",
              Currency: "USD",
              Category: "Footwear",
              Image: "",
            },
          ],
          facets: { brands: [], colors: [], fabrics: [] },
        },
      }),
    );

    const searchInput = page.getByTestId("search-input");
    await searchInput.fill("shoes");
    await searchInput.press("Enter");

    await expect(page).toHaveURL(/.*q=shoes.*/);

    await expect(page.getByTestId("product-card-1")).toBeVisible();
    await expect(page.getByText("Cool Shoes")).toBeVisible();
  });

  test("shows no results found state", async ({ page }) => {
    await page.route("**/search?sort=relevance&q=asdfasdf*", (route) =>
      route.fulfill({
        status: 200,
        json: {
          next: false,
          products: [],
          facets: { brands: [], colors: [], fabrics: [] },
        },
      }),
    );

    const searchInput = page.getByTestId("search-input");
    await searchInput.fill("asdfasdf");
    await searchInput.press("Enter");

    await expect(page.getByText("No results found")).toBeVisible();
    await expect(
      page.getByText("Try changing your words or removing some filters to see more items."),
    ).toBeVisible();
  });

  test("clears search input via cancel button", async ({ page }) => {
    const searchInput = page.getByTestId("search-input");
    await searchInput.fill("shoes");
    await expect(searchInput).toHaveValue("shoes");

    await page.getByTestId("search-cancel-btn").click();
    await expect(searchInput).toHaveValue("");
    await expect(page).not.toHaveURL(/.*q=shoes.*/);
  });

  test("opens filters bottom sheet and applies filter", async ({ page }) => {
    await page.route("**/search?sort=relevance&sale=true*", (route) =>
      route.fulfill({
        status: 200,
        json: { next: false, products: [], facets: { brands: [], colors: [], fabrics: [] } },
      }),
    );

    await page.getByTestId("filter-btn").click();

    await expect(page.getByText("Filters")).toBeVisible();

    await page.getByText("Sale").click();
    await page.getByTestId("sheet-apply-filters").click();

    await expect(page).toHaveURL(/.*sale=true.*/);
  });

  test("handles search network failure gracefully", async ({ page }) => {
    await page.route("**/search?sort=relevance&q=error*", (route) =>
      route.fulfill({
        status: 500,
        json: { error: "Search failed" },
      }),
    );

    const searchInput = page.getByTestId("search-input");
    await searchInput.fill("error");
    await searchInput.press("Enter");

    await expect(page.getByText("No results found")).toBeVisible();
  });
});
