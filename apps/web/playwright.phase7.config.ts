import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3417";
const apiURL = "http://127.0.0.1:58000";

export default defineConfig({
  testDir: "./tests/phase7-e2e",
  outputDir: "./test-results/phase7-e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["line"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    video: "off",
  },
  webServer: [
    {
      command:
        "uv run --project ../../backend uvicorn pubg_insight.api.app:app --host 127.0.0.1 --port 58000",
      url: `${apiURL}/health/live`,
      reuseExistingServer: false,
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
      command: "corepack pnpm exec next dev --hostname 127.0.0.1 --port 3417",
      url: `${baseURL}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        APP_ENV: "local",
        PORT: "3417",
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
        SMTP_PORT: process.env.MAILPIT_SMTP_PORT || "51025",
        SMTP_FROM: "no-reply@local.pubg-insight.test",
        HIBP_ENABLED: "false",
        TURNSTILE_MODE: "test",
      },
    },
  ],
});
