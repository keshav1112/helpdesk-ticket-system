import { defineConfig, devices } from "@playwright/test";
import { childEnv, testEnv } from "./env";

const clientUrl = `http://localhost:${testEnv.clientPort}`;
const serverUrl = `http://localhost:${testEnv.serverPort}`;

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  // Tests share one database, so run them serially.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: clientUrl,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      testIgnore: /.*\.setup\.ts/,
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      name: "API (test db)",
      command: "bun src/index.ts",
      cwd: "../server",
      env: childEnv,
      url: `${serverUrl}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      name: "Client",
      command: `bunx --bun vite --port ${testEnv.clientPort} --strictPort`,
      cwd: "../client",
      env: { ...childEnv, API_PROXY_TARGET: serverUrl },
      url: clientUrl,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
