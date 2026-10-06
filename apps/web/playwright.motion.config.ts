import { defineConfig, devices } from "@playwright/test";

/**
 * Dedicated motion-review lane.
 *
 * Kept separate from the reduced-motion pixel-golden gate. Each interaction
 * runs once with real project motion and once with reduced motion; tests save
 * deterministic review artifacts under test-results/motion-review-artifacts/.
 */
export default defineConfig({
  testDir: "./tests/motion-review",
  outputDir: "./test-results/motion-review/raw",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["line"]],
  use: {
    baseURL: "http://127.0.0.1:4401",
    trace: "off",
    video: {
      mode: "on",
      size: { width: 1440, height: 900 },
    },
    viewport: { width: 1440, height: 900 },
    contextOptions: {
      deviceScaleFactor: 1,
    },
  },
  projects: [
    {
      name: "motion-enabled",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        reducedMotion: "no-preference",
      },
    },
    {
      name: "reduced",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      },
    },
  ],
  webServer: {
    command: "node tests/visual/serve.mjs storybook-static 4401",
    url: "http://127.0.0.1:4401/index.json",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
