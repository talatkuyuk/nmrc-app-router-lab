import { defineConfig } from "@playwright/test";

const port = Number(process.env.NMRC_TEST_PORT || 3216);
const baseURL = `http://127.0.0.1:${port}`;

// "standard" serves the current build with `next start`. "standalone" serves
// `.next/standalone` from an isolated copy (scripts/standalone-server.mjs);
// only the native fallback and stress-standalone suites target that deployment.
const deployment = process.env.NMRC_DEPLOYMENT === "standalone" ? "standalone" : "standard";

export default defineConfig({
  testDir: "./tests",
  ...(deployment === "standalone"
    ? { testMatch: ["native-fallback.spec.mjs", "stress-standalone.spec.mjs"] }
    : { testIgnore: "stress-standalone.spec.mjs" }),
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
    command:
      deployment === "standalone"
        ? "node scripts/standalone-server.mjs"
        : `npm run start -- --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 90_000,
    // SIGTERM instead of SIGKILL, so the standalone script can remove its copy.
    ...(deployment === "standalone" && { gracefulShutdown: { signal: "SIGTERM", timeout: 15_000 } }),
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      NMRC_DEPLOYMENT: deployment,
      PORT: String(port),
    },
  },
});
