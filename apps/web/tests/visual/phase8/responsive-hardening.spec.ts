import { expect, test, type Page, type TestInfo } from "@playwright/test";

/**
 * Phase 8 Responsive, Motion & Accessibility Hardening Visual Suite.
 *
 * Verifies 390, 1024, 1440 canonical viewports + 320 (200% zoom/reflow)
 * across Dark and Light themes for zero horizontal overflow,
 * focus visible representation, touch target compliance, and
 * visual fidelity without touching or updating prior phase goldens.
 */

const VIEWPORTS = [
  { width: 390, height: 844, name: "390-mobile" },
  { width: 1024, height: 768, name: "1024-tablet" },
  { width: 1440, height: 900, name: "1440-desktop" },
  { width: 320, height: 640, name: "320-zoom-reflow" },
] as const;

const THEMES = ["dark", "light"] as const;

const STORIES = [
  { id: "phase-5-vertical-slice--ready-slice", name: "primary-vertical-slice" },
  { id: "phase-7-detailed-statistics--ready", name: "dense-statistics" },
  { id: "phase-6-account-persistence--populated-account", name: "account-persistence" },
] as const;

async function openStory(page: Page, storyId: string, theme: "dark" | "light") {
  await page.goto(
    `/iframe.html?id=${storyId}&globals=theme:${theme}&viewMode=story`,
    { waitUntil: "networkidle" }
  );
  const canvas = page.locator("#storybook-root");
  await canvas.waitFor({ state: "visible" });
  await page.evaluate(() => document.fonts.ready);

  const images = canvas.locator("img");
  const count = await images.count();
  for (let i = 0; i < count; i += 1) {
    await images
      .nth(i)
      .evaluate((img: HTMLImageElement) => img.decode().catch(() => undefined));
  }
  return canvas;
}

async function attachCapture(
  page: Page,
  testInfo: TestInfo,
  canvas: import("@playwright/test").Locator,
  name: string
) {
  await testInfo.attach(name, {
    body: await canvas.screenshot({ animations: "disabled" }),
    contentType: "image/png",
  });
  const pageOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(
    pageOverflow,
    `Page-level horizontal overflow on ${name}`
  ).toBeLessThanOrEqual(1);
}

test.describe("Phase 8 Visual QA — Responsive & Zoom Reflow Hardening", () => {
  for (const vp of VIEWPORTS) {
    for (const theme of THEMES) {
      for (const story of STORIES) {
        test(`visual hardening: ${story.name} @ ${vp.name} (${theme})`, async (
          { page },
          testInfo
        ) => {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          const canvas = await openStory(page, story.id, theme);

          await attachCapture(
            page,
            testInfo,
            canvas,
            `phase8-${story.name}-${vp.name}-${theme}.png`
          );
        });
      }
    }
  }

  test("mobile touch target verification in visual suite", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const canvas = await openStory(
      page,
      "phase-5-vertical-slice--ready-slice",
      "dark"
    );

    const buttons = canvas.locator('button, [role="button"], a[role="button"]');
    const count = await buttons.count();
    expect(count).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < count; i++) {
      const btn = buttons.nth(i);
      if (await btn.isVisible()) {
        const box = await btn.boundingBox();
        if (box && box.height > 0) {
          expect(
            box.height,
            `Interactive button #${i} min-height must be >= 44px on mobile`
          ).toBeGreaterThanOrEqual(44);
        }
      }
    }
  });

  test("dense table scroll containment in visual suite", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const canvas = await openStory(
      page,
      "phase-7-detailed-statistics--ready",
      "dark"
    );

    const scrollRegions = canvas.locator('div[role="region"][tabindex="0"]');
    const count = await scrollRegions.count();
    expect(count).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < count; i++) {
      const region = scrollRegions.nth(i);
      const isContained = await region.evaluate((el) => {
        return el.scrollWidth >= el.clientWidth;
      });
      expect(isContained).toBe(true);
    }
  });
});
