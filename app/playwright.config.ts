import { defineConfig, devices } from "@playwright/test";

const AUTH_STATE = "e2e/.auth/user.json";

export default defineConfig({
  timeout: 120 * 1000,
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  globalSetup: "./e2e/seed.ts",
  use: {
    baseURL: "http://localhost:8081",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium",
      testIgnore: /auth\.setup\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        storageState: AUTH_STATE,
      },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      command:
        "EXPO_PUBLIC_API_URL=http://localhost:5002 EXPO_PUBLIC_AGENT_URL=http://localhost:5003 pnpm web",
      url: "http://localhost:8081",
      timeout: 120 * 1000,
      reuseExistingServer: false,
    },
  ],
});
