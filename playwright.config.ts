import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:5175/czairwh/",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5175",
    url: "http://127.0.0.1:5175/czairwh/",
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /scroll\.spec\.ts|pwa\.spec\.ts|barcode\.spec\.ts/ },
    { name: "touch", use: { ...devices["Pixel 5"] }, testMatch: /scroll\.spec\.ts/ },
    { name: "webkit-iphone", use: { ...devices["iPhone 15 Pro"], browserName: "webkit" }, testMatch: /pwa\.spec\.ts|barcode\.spec\.ts|products-more\.spec\.ts/ },
  ],
});
