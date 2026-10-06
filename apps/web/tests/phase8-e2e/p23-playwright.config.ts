import { defineConfig } from "@playwright/test";
import path from "node:path";

const baseURL = process.env.P23_BASE_URL ?? "http://127.0.0.1:3157";

export default defineConfig({
  testDir: ".",
  outputDir: "../../test-results/p23-e2e",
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
