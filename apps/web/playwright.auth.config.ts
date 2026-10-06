import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

const baseURL = "http://127.0.0.1:3410";
const apiURL = "http://127.0.0.1:58027";
const backendPython = resolve(process.cwd(), "../../backend/.venv/Scripts/python.exe");
const nextCli = resolve(process.cwd(), "node_modules/next/dist/bin/next");
const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required auth E2E environment variable: ${name}`);
  return value;
};
const backendDatabaseUrl = requireEnv("DATABASE_URL").replace(
  /^postgresql:(?!\+psycopg)/,
  "postgresql+psycopg:",
);

export default defineConfig({
  testDir: "./tests/auth-e2e",
  outputDir: "./test-results/auth-e2e",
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
        `"${backendPython}" -m uvicorn pubg_insight.api.app:app --host 127.0.0.1 --port 58027`,
      url: `${apiURL}/health/live`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        DATABASE_URL: backendDatabaseUrl,
        REDIS_URL: requireEnv("REDIS_URL"),
        PUBG_FIXTURE_TRANSPORT: "true",
        PUBG_API_KEY: "dummy-test-key",
        BETTER_AUTH_JWKS_URL: `${baseURL}/api/auth/jwks`,
        BETTER_AUTH_JWT_ISSUER: baseURL,
        BETTER_AUTH_JWT_AUDIENCE: "pubg-insight-api",
      },
    },
    {
      command: `"${process.execPath}" "${nextCli}" dev --hostname 127.0.0.1 --port 3410`,
      url: `${baseURL}/api/auth/get-session`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        APP_ENV: "local",
        BETTER_AUTH_URL: baseURL,
        BETTER_AUTH_SECRET: requireEnv("BETTER_AUTH_SECRET"),
        BETTER_AUTH_TRUSTED_ORIGINS: baseURL,
        BETTER_AUTH_JWT_ISSUER: baseURL,
        BETTER_AUTH_JWT_AUDIENCE: "pubg-insight-api",
        DATABASE_URL: requireEnv("DATABASE_URL"),
        REDIS_URL: requireEnv("REDIS_URL"),
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: process.env.MAILPIT_SMTP_PORT || "51025",
        SMTP_FROM: "no-reply@local.pubg-insight.test",
        HIBP_ENABLED: "false",
        GOOGLE_CLIENT_ID: "fixture-google-client-id",
        GOOGLE_CLIENT_SECRET: "fixture-google-client-secret",
        DISCORD_CLIENT_ID: "fixture-discord-client-id",
        DISCORD_CLIENT_SECRET: "fixture-discord-client-secret",
        KAKAO_ENABLED: "true",
        NEXT_PUBLIC_KAKAO_ENABLED: "true",
        KAKAO_CLIENT_ID: "fixture-kakao-rest-api-key",
        KAKAO_CLIENT_SECRET: "fixture-kakao-client-secret",
        KAKAO_BIZ_APP_VERIFIED: "true",
        KAKAO_EMAIL_SCOPE_APPROVED: "true",
        KAKAO_LOGIN_ENABLED_CONFIRMED: "true",
        KAKAO_REDIRECT_URI_CONFIRMED: "true",
        KAKAO_PRIVACY_REQUIREMENTS_CONFIRMED: "true",
        TURNSTILE_MODE: "test",
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: "fixture-site-key",
      },
    },
  ],
});
