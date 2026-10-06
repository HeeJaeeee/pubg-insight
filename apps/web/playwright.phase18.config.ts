import { defineConfig } from "@playwright/test";
import path from "node:path";

const baseURL = "http://127.0.0.1:3100";
const apiURL = "http://127.0.0.1:58000";
const WEB_ROOT = path.resolve(__dirname);

export default defineConfig({
  testDir: "./tests/phase18-e2e",
  outputDir: "./test-results/phase18-e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["line"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  webServer: [
    {
      command:
        "uv run --project ../../backend uvicorn pubg_insight.api.app:app --host 127.0.0.1 --port 58000",
      cwd: WEB_ROOT,
      url: `${apiURL}/health/live`,
      reuseExistingServer: true,
      timeout: 30_000,
      env: {
        DATABASE_URL:
          "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight",
        REDIS_URL: "redis://:change-me-local-only@127.0.0.1:56379/0",
        PUBG_FIXTURE_TRANSPORT: "true",
        PUBG_API_KEY: "dummy-test-key",
        BETTER_AUTH_JWKS_URL: `${baseURL}/api/auth/jwks`,
        BETTER_AUTH_JWT_ISSUER: baseURL,
        BETTER_AUTH_JWT_AUDIENCE: "pubg-insight-api",
      },
    },
    {
      command: "node scripts/start-standalone-test-server.mjs",
      cwd: WEB_ROOT,
      url: `${baseURL}/api/health`,
      reuseExistingServer: true,
      timeout: 60_000,
      env: {
        APP_ENV: "local",
        PORT: "3100",
        BETTER_AUTH_URL: baseURL,
        BETTER_AUTH_SECRET:
          process.env.BETTER_AUTH_SECRET ||
          "test-secret-long-enough-for-better-auth-1234567890",
        BETTER_AUTH_TRUSTED_ORIGINS: baseURL,
        BETTER_AUTH_JWT_ISSUER: baseURL,
        BETTER_AUTH_JWT_AUDIENCE: "pubg-insight-api",
        DATABASE_URL:
          "postgresql://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight",
        REDIS_URL: "redis://:change-me-local-only@127.0.0.1:56379/0",
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: process.env.MAILPIT_SMTP_PORT || "51125",
        SMTP_FROM: "no-reply@local.pubg-insight.test",
        HIBP_ENABLED: "false",
        TURNSTILE_MODE: "test",
      },
    },
  ],
});
