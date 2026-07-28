import { test, expect } from "@playwright/test";

test.describe("Spotlight (AI Chat) Screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/chat/history*", (route) =>
      route.fulfill({
        status: 200,
        json: { messages: [], title: "New Chat" },
      }),
    );
    await page.goto("/spotlight");
  });

  test("renders empty state correctly", async ({ page }) => {
    await expect(page.getByText("Hi! I'm Tokio")).toBeVisible();
    await expect(
      page.getByText("Your AI fashion stylist. Ask me anything about fashion!"),
    ).toBeVisible();

    const suggestionPrompts = page.getByTestId("suggestion-prompt");
    await expect(suggestionPrompts.first()).toBeVisible();
  });

  test("clicking suggestion populates text input", async ({ page }) => {
    const suggestionPrompt = page.getByTestId("suggestion-prompt").first();
    const text = await suggestionPrompt.textContent();

    await suggestionPrompt.click();

    const input = page.getByTestId("spotlight-input");
    await expect(input).toHaveValue(text || "");
  });

  test("sends a user message and adds it to the list", async ({ page }) => {
    await page.route("**/api/chat", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: "data: [DONE]\n\n",
      }),
    );

    const input = page.getByTestId("spotlight-input");
    await input.fill("What is trending today?");

    const sendBtn = page.getByTestId("spotlight-send-btn");
    await expect(sendBtn).toBeEnabled();

    await sendBtn.click();

    const userBubble = page.getByTestId("chat-bubble-user").last();
    await expect(userBubble).toBeVisible();
    await expect(userBubble.locator("text=What is trending today?")).toBeVisible();

    await expect(input).toHaveValue("");
  });

  test("handles chat history load failure", async ({ page }) => {
    await page.route("**/api/chat/history*", (route) =>
      route.fulfill({
        status: 500,
        json: { error: "Network Error" },
      }),
    );
    await page.reload();

    await expect(page.getByText("Failed to load chat history.")).toBeVisible();
  });

  test("handles chat stream error", async ({ page }) => {
    await page.route("**/api/chat", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: 'event: error\ndata: {"error":"Rate limited"}\n\n',
      }),
    );

    const input = page.getByTestId("spotlight-input");
    await input.fill("Hello");
    await page.getByTestId("spotlight-send-btn").click();

    await expect(page.getByText("Rate limited")).toBeVisible();
  });

  test("handles network timeout during chat stream", async ({ page }) => {
    await page.route("**/api/chat", (route) =>
      route.fulfill({
        status: 504,
        json: { error: "Gateway Timeout" },
      }),
    );

    const input = page.getByTestId("spotlight-input");
    await input.fill("What should I wear today?");
    await page.getByTestId("spotlight-send-btn").click();

    await expect(page.getByText("Connection failed. Please try again.")).toBeVisible();
  });

  test("handles sudden stream drop without [DONE] signal", async ({ page }) => {
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
        body:
          "data: " +
          JSON.stringify({ message: { Role: "ai", Text: "Halfway through a sen" } }) +
          "\n\n",
      });
    });

    const input = page.getByTestId("spotlight-input");
    await input.fill("Tell me a story");
    await page.getByTestId("spotlight-send-btn").click();

    await expect(page.getByText("Halfway through a sen")).toBeVisible();

    await expect(page.getByTestId("spotlight-send-btn")).toBeEnabled();
  });
});
