import { defineConfig, devices } from "@playwright/test";

/**
 * PUBG Insight canonical visual gate.
 *
 * Pixel goldens use deterministic reduced-motion final states. The Storybook
 * preview pins reducedMotion="always" and deterministic Dark/Light via story
 * globals, so captured pixels are reproducible. Interaction/motion behavior
 * is tested separately in the vitest suite.
 */
export default defineConfig({
  testDir: "./tests/visual",
  testIgnore: ["motion-review.spec.ts"],
  outputDir: "./test-results/visual",
  snapshotPathTemplate: "{testDir}/__snapshots__/{testFileName}/{arg}{ext}",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["line"]],
  use: {
    baseURL: "http://127.0.0.1:4401",
    trace: "off",
    video: "off",
    reducedMotion: "reduce",
    contextOptions: {
      deviceScaleFactor: 1,
    },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "node tests/visual/serve.mjs storybook-static 4401",
    url: "http://127.0.0.1:4401/index.json",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
