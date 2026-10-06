import { defineConfig } from "@playwright/test";
import path from "node:path";

const baseURL = "http://127.0.0.1:3127";
const WEB_ROOT = path.resolve(__dirname, "../..");

export default defineConfig({
  testDir: ".",
  outputDir: "../../test-results/p22-e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["line"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    video: "off",
  },
  webServer: {
    command: "corepack pnpm exec next start --hostname 127.0.0.1 --port 3127",
    cwd: WEB_ROOT,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      APP_ENV: "local",
      PORT: "3127",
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
      SMTP_PORT: "51125",
      SMTP_FROM: "no-reply@local.pubg-insight.test",
      HIBP_ENABLED: "false",
      TURNSTILE_MODE: "test",
      NEXT_PUBLIC_KAKAO_ENABLED: "true",
    },
  },
});
