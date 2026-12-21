import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  timeout: 60000,
  outputDir: ".local/playwright",
  use: {
    baseURL: "http://127.0.0.1:3188",
    channel: process.env.BROWSER_CHANNEL || undefined,
  },
  webServer: {
    command: "node --import tsx tests/browser/server.ts",
    url: "http://127.0.0.1:3188/ready",
    timeout: 60000,
    reuseExistingServer: false,
  },
});
