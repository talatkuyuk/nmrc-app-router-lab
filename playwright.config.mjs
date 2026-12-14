import { defineConfig } from "@playwright/test";

const port = Number(process.env.NMRC_TEST_PORT || 3216);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: "list",
  use: { baseURL, browserName: "chromium", screenshot: "only-on-failure", trace: "retain-on-failure" },
  projects: [
    { name: "SSR (JavaScript disabled)", use: { javaScriptEnabled: false } },
    { name: "Browser (JavaScript enabled)", use: { javaScriptEnabled: true } },
  ],
  webServer: {
    command: `npm run start -- --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 90_000,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
