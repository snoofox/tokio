import { test, expect } from "@playwright/test";

test.describe("Chat History Screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/chat/threads", (route) => {
      if (route.request().method() === "DELETE") {
        return route.fulfill({ status: 200, json: { success: true } });
      }
      return route.fulfill({
        status: 200,
        json: [{ id: "t1", title: "Summer outfits", createdAt: new Date().toISOString() }],
      });
    });

    await page.goto("/spotlight/history");
  });

  test("renders chat history list", async ({ page }) => {
    await expect(page.getByTestId("history-skeleton")).not.toBeVisible();
    await expect(page.getByText("Summer outfits")).toBeVisible();
  });

  test("handles fetch error", async ({ page }) => {
    await page.route("**/api/chat/threads", (route) =>
      route.fulfill({ status: 504, json: { error: "Timeout loading threads" } }),
    );
    await page.reload();
    await expect(page.getByText("Timeout loading threads")).toBeVisible();
  });

  test("handles delete conversation failure gracefully", async ({ page }) => {
    await page.route("**/api/chat/threads/t1", (route) => route.fulfill({ status: 500 }));

    await page.getByText("close").first().click();

    await expect(page.getByText("Failed to delete conversation.")).toBeVisible();
  });

  test("renders empty state correctly when no history", async ({ page }) => {
    await page.route("**/api/chat/threads", (route) =>
      route.fulfill({
        status: 200,
        json: [],
      }),
    );
    await page.reload();

    await expect(page.getByText("No chats yet")).toBeVisible();
  });
});
