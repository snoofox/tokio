import { test, expect } from "@playwright/test";

test.describe("Alerts Screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/auth/me", (route) =>
      route.fulfill({ status: 200, json: { user: { ID: 1, Name: "Test User" } } }),
    );
    await page.route("**/auth/refresh", (route) =>
      route.fulfill({ status: 200, json: { access: "dummy", refresh: "dummy" } }),
    );
    await page.route("**/likes*", (route) =>
      route.fulfill({ status: 200, json: { products: [], next: false, page: 1 } }),
    );
    await page.route("**/alerts*", (route) => {
      if (route.request().resourceType() === "document") return route.fallback();
      if (route.request().method() === "DELETE") {
        return route.fulfill({ status: 200, json: { success: true } });
      }
      return route.fulfill({ status: 200, json: { alerts: [] } });
    });

    await page.goto("/alerts");
  });

  test.skip("renders empty state and opens bottom sheet", async ({ page }) => {
    await expect(page.getByText("Items you're tracking")).toBeVisible();
    await page.getByTestId("add-alert-btn").click();
    await expect(page.getByText("Track a Product")).toBeVisible();
  });

  test("searches for product and creates an alert", async ({ page }) => {
    await page.getByTestId("add-alert-btn").click();

    await page.route("**/search?q=jacket*", (route) =>
      route.fulfill({
        status: 200,
        json: {
          products: [
            {
              ID: 1,
              Title: "Cool Jacket",
              Price: "100.00",
              Currency: "USD",
              Image: "",
            },
          ],
        },
      }),
    );

    const searchInput = page.getByTestId("alert-search-input");
    await searchInput.fill("jacket");

    const productRow = page.getByTestId("product-row-1");
    await expect(productRow).toBeVisible();
    await productRow.click();

    await expect(page.getByText("Set Your Target Price")).toBeVisible();

    const priceInput = page.getByTestId("target-price-input");
    await priceInput.fill("80");

    await page.route("**/product/1/alert", async (route) => {
      await page.route("**/alerts*", (r) =>
        r.fulfill({
          status: 200,
          json: {
            alerts: [
              {
                ID: 99,
                TargetPrice: 80,
                IsActive: true,
                Product: {
                  ID: 1,
                  Title: "Cool Jacket",
                  Price: 100,
                  Currency: "USD",
                  Images: [""],
                },
              },
            ],
          },
        }),
      );
      return route.fulfill({
        status: 200,
        json: {
          alert: {
            ID: 99,
            TargetPrice: 80,
            IsActive: true,
            Product: { ID: 1, Title: "Cool Jacket", Price: 100, Currency: "USD" },
          },
        },
      });
    });

    await page.getByTestId("start-tracking-btn").click();

    await expect(page.getByTestId("alert-card-99")).toBeVisible();
    await expect(page.getByText("Cool Jacket").first()).toBeVisible();
    await expect(page.getByText("Your target: USD 80")).toBeVisible();
  });

  test("removes an alert", async ({ page }) => {
    page.on("dialog", (dialog) => dialog.accept());

    let isDeleted = false;

    // Handle the GET request
    await page.route("**/alerts*", (route) => {
      if (route.request().resourceType() === "document") return route.fallback();
      return route.fulfill({
        status: 200,
        json: {
          alerts: isDeleted
            ? []
            : [
                {
                  ID: 100,
                  TargetPrice: 50,
                  IsActive: true,
                  Product: {
                    ID: 2,
                    Title: "Old Jacket",
                    Price: 60,
                    Currency: "USD",
                    Images: [""],
                  },
                },
              ],
        },
      });
    });

    // Handle the DELETE request
    await page.route("**/alerts/100", (route) => {
      isDeleted = true;
      return route.fulfill({ status: 200, json: { success: true } });
    });

    await page.reload();

    const alertCard = page.getByTestId("alert-card-100");
    await expect(alertCard).toBeVisible();

    await page.getByTestId("remove-alert-100").click();
    await expect(alertCard).toBeHidden();
  });

  test("handles alert creation failure", async ({ page }) => {
    await page.getByTestId("add-alert-btn").click();
    await page.route("**/search?q=jacket*", (route) =>
      route.fulfill({
        status: 200,
        json: {
          products: [{ ID: 1, Title: "Fail Jacket", Price: "100", Currency: "USD", Image: "" }],
        },
      }),
    );
    await page.getByTestId("alert-search-input").fill("jacket");
    await page.getByTestId("product-row-1").click();

    await page.getByTestId("target-price-input").fill("80");

    await page.route("**/product/1/alert", (route) =>
      route.fulfill({
        status: 500,
        json: { error: "Server exploded" },
      }),
    );

    await page.getByTestId("start-tracking-btn").click();
    await expect(page.getByText("Server exploded")).toBeVisible();
  });

  test("handles alert deletion failure", async ({ page }) => {
    page.on("dialog", (dialog) => dialog.accept());
    await page.route("**/alerts*", (route) => {
      if (route.request().resourceType() === "document") return route.fallback();
      return route.fulfill({
        status: 200,
        json: {
          alerts: [
            {
              ID: 101,
              TargetPrice: 50,
              IsActive: true,
              Product: { ID: 2, Title: "Old Jacket", Price: 60, Currency: "USD", Images: [""] },
            },
          ],
        },
      });
    });
    await page.reload();

    await page.route("**/alerts/101", (route) =>
      route.fulfill({
        status: 500,
        json: { error: "Could not delete tracker" },
      }),
    );

    await page.getByTestId("remove-alert-101").click();
    await page.getByTestId("remove-alert-101").click();
    await expect(page.getByText("Could not delete tracker").first()).toBeVisible();
  });

  test("handles initial fetch network failure gracefully", async ({ page }) => {
    await page.route("**/alerts*", (route) => {
      if (route.request().resourceType() === "document") return route.fallback();
      return route.fulfill({
        status: 504,
        json: { error: "Gateway Timeout" },
      });
    });
    await page.reload();

    await expect(
      page.getByText("The server took too long to respond. Please try again."),
    ).toBeVisible();
  });
});
