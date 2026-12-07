import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:4197";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.js",
  use: {
    baseURL: url,
    launchOptions: { executablePath: process.env.PORTFOLIO_CHROMIUM || undefined },
  },
  webServer: { command: "npm run preview -- --host 127.0.0.1 --port 4197 --strictPort", url },
});
