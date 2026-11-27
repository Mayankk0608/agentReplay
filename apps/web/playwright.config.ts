import { defineConfig } from "@playwright/test";

const runningBase = process.env.AGENTREPLAY_TEST_BASE;
const baseURL = runningBase ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    browserName: "chromium",
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      executablePath: process.env.AGENTREPLAY_TEST_CHROMIUM,
      args: ["--no-proxy-server"],
    },
  },
  webServer: runningBase
    ? undefined
    : {
        command: "node tests/start-production.mjs",
        url: baseURL,
        timeout: 30_000,
      },
});
