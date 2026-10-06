import { defineConfig } from "@playwright/test";

const baseURL = process.env.P24_BASE_URL ?? "http://127.0.0.1:3158";

export default defineConfig({
  testDir: ".",
  outputDir: "../../test-results/p24-e2e",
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
});
