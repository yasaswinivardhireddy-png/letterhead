import { defineConfig } from "@playwright/test";

const port = 4200;
export default defineConfig({
  testDir: "e2e",
  // The tests share one running system, so they run one after the other.
  workers: 1,
  timeout: 40_000,
  expect: { timeout: 8_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure", ...(process.env.CI ? {} : { channel: "msedge" }) },
  webServer: {
    command: "node scripts/stack.ts --fresh", url: `http://localhost:${port}/readyz`, timeout: 90_000, stdout: "ignore",
    env: { ...(process.env as Record<string, string>), BASE_PORT: String(port), CONTROL_TOKEN: "token-for-end-to-end-tests", FAILURE_TESTS: "1", QUIET: "1" },
  },
});
