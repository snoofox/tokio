import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  timeout: 120 * 1000,
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: "http://localhost:8081",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        executablePath:
          process.env.HOME + "/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome",
      },
    },
  ],
  webServer: {
    command: "pnpm web",
    url: "http://localhost:8081",
    timeout: 120 * 1000,
    reuseExistingServer: !process.env.CI,
  },
});
