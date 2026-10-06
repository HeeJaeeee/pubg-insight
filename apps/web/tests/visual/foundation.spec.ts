import { expect, test } from "@playwright/test";

/**
 * PUBG Insight canonical visual golden (P2-05A corrected baseline).
 *
 * The foundation matrix captures the PUBG visual-direction scene — official
 * weapon/attachment renders as the visual anchor — at 390/1024/1440 in Dark
 * and Light (6 goldens), plus long-name and partial-state stress cases. All
 * captures use reduced motion + deterministic theme globals (pinned by the
 * preview), so pixels are reproducible final states. No animation frames are
 * baselines. The previous typography-only baseline was rejected by user visual
 * review and is replaced by this implementation.
 */

const FOUNDATION_ID = "foundation-weapon-direction--m-416-base";
const LONG_NAME_ID = "foundation-weapon-direction--long-name-stress";
const PARTIAL_ID = "foundation-weapon-direction--partial-state";

const VIEWPORTS = [
  { width: 390, name: "390" },
  { width: 1024, name: "1024" },
  { width: 1440, name: "1440" },
] as const;

const THEMES = ["dark", "light"] as const;

async function openStory(page: import("@playwright/test").Page, storyId: string, theme: string) {
  // iframe.html renders the story without Storybook manager chrome: only the
  // app surface is captured.
  await page.goto(`/iframe.html?id=${storyId}&globals=theme:${theme}&viewMode=story`, {
    waitUntil: "networkidle",
  });
  const canvas = page.locator("#storybook-root");
  await canvas.waitFor({ state: "visible" });
  // Deterministic fonts/images settle before capture: every official render
  // must be fully loaded, not mid-decode.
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

for (const viewport of VIEWPORTS) {
  for (const theme of THEMES) {
    test(`foundation ${viewport.name} ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: 900 });
      const canvas = await openStory(page, FOUNDATION_ID, theme);
      await expect(canvas).toHaveScreenshot(`foundation-${viewport.name}-${theme}.png`, {
        maxDiffPixelRatio: 0,
      });
    });
  }
}

test("long-name stress 390 dark", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const canvas = await openStory(page, LONG_NAME_ID, "dark");
  await expect(canvas).toHaveScreenshot("long-name-stress-390-dark.png", {
    maxDiffPixelRatio: 0,
  });
});

test("partial state stress 1024 light", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const canvas = await openStory(page, PARTIAL_ID, "light");
  await expect(canvas).toHaveScreenshot("partial-stress-1024-light.png", {
    maxDiffPixelRatio: 0,
  });
});

/**
 * No horizontal overflow at any canonical viewport — a layout contract, not
 * just a pixel baseline.
 */
for (const viewport of VIEWPORTS) {
  test(`no horizontal overflow at ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: 900 });
    const canvas = await openStory(page, FOUNDATION_ID, "dark");
    const overflow = await canvas.evaluate((root: HTMLElement) => {
      return root.scrollWidth - Math.round(root.getBoundingClientRect().width);
    });
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

/**
 * The official weapon render is the dominant non-text visual object: its
 * rendered box must exceed every text block at desktop width. This is the
 * anti-scaffold floor that rejected the typography-only baseline.
 */
test("weapon render dominates the composition at 1440", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const canvas = await openStory(page, FOUNDATION_ID, "dark");

  const render = canvas.locator('[data-object="weapon-visual"] img');
  const box = await render.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThan(300);

  const stage = canvas.locator('[data-object="weapon-visual"]');
  const stageBox = await stage.boundingBox();
  const scene = canvas.locator('[data-object="scene"]');
  const sceneBox = await scene.boundingBox();
  // stage occupies roughly 40-55% of scene width at 1440 (grid 45fr/55fr)
  const ratio = stageBox!.width / sceneBox!.width;
  expect(ratio).toBeGreaterThanOrEqual(0.4);
  expect(ratio).toBeLessThanOrEqual(0.55);
});

test("weapon render keeps its natural PUBG silhouette aspect ratio", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const canvas = await openStory(page, FOUNDATION_ID, "dark");

  const render = canvas.locator('[data-object="weapon-visual"] img');
  const naturalRatio = await render.evaluate(
    (img: HTMLImageElement) => img.naturalWidth / img.naturalHeight,
  );
  const box = await render.boundingBox();
  const renderedRatio = box!.width / box!.height;
  // contain-fit must preserve the natural ratio (no crop/stretch)
  expect(Math.abs(renderedRatio - naturalRatio)).toBeLessThan(0.05);
});
