import { defineConfig, devices } from "@playwright/test";

const APP_PORT = 3520;
const BASE_URL = `http://localhost:${APP_PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "api",
      testMatch: /api\/.*\.spec\.ts/,
      use: { baseURL: BASE_URL },
    },
    {
      name: "ui",
      testMatch: /ui\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: BASE_URL },
    },
    {
      name: "a11y",
      testMatch: /a11y\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: BASE_URL },
    },
  ],
  webServer: [
    {
      command: "node scripts/e2e-app-server.mjs",
      url: `${BASE_URL}/login`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: "node tests/fixtures/mock-anthropic.mjs",
      url: "http://127.0.0.1:3521/health",
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: "node tests/fixtures/mock-oauth-server.mjs",
      url: "http://127.0.0.1:3522/health",
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: "node tests/fixtures/http-mcp-server.mjs",
      url: "http://127.0.0.1:3523/health",
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
