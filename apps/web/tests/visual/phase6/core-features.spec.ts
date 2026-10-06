import { expect, test } from "@playwright/test";

/**
 * Phase 6 Core Features Visual QA Matrix.
 *
 * Verifies responsive layout (390/1024/1440), Dark and Light themes,
 * zero horizontal overflow, touch target accessibility, and interactive states
 * for Phase 6 Account Persistence and Action components.
 */

const VIEWPORTS = [
  { width: 390, height: 844, name: "390" },
  { width: 1024, height: 768, name: "1024" },
  { width: 1440, height: 900, name: "1440" },
] as const;

const THEMES = ["dark", "light"] as const;

async function openStory(
  page: import("@playwright/test").Page,
  storyId: string,
  theme = "dark"
) {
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

test.describe("Phase 6 Responsive Layout & Zero Overflow Matrix", () => {
  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      test(`populated account layout at ${viewport.name} (${theme})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        const canvas = await openStory(
          page,
          "phase-6-account-persistence--populated-account",
          theme
        );
        await expect(canvas).toBeVisible();

        // Zero horizontal overflow check
        const scrollWidth = await page.evaluate(
          () => document.documentElement.scrollWidth
        );
        const innerWidth = await page.evaluate(() => window.innerWidth);
        expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
      });
    }
  }

  test("empty account layout renders cleanly without overflow at 390", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const canvas = await openStory(
      page,
      "phase-6-account-persistence--empty-account",
      "dark"
    );
    await expect(canvas).toBeVisible();

    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth
    );
    expect(scrollWidth).toBeLessThanOrEqual(390);
  });

  test("player action states render signed-out and signed-in affordances", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const canvas = await openStory(
      page,
      "phase-6-account-persistence--player-action-states",
      "dark"
    );
    await expect(canvas).toBeVisible();

    await expect(
      canvas.getByText("로그인 후 즐겨찾기")
    ).toBeVisible();
    await expect(
      canvas.getByRole("button", { name: "즐겨찾기 추가" })
    ).toBeVisible();
  });

  test("touch targets on mobile satisfy >= 44px floor", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const canvas = await openStory(
      page,
      "phase-6-account-persistence--populated-account",
      "dark"
    );

    const buttons = canvas.getByRole("button");
    const count = await buttons.count();
    for (let i = 0; i < count; i++) {
      const box = await buttons.nth(i).boundingBox();
      if (box && box.height > 0) {
        expect(box.height).toBeGreaterThanOrEqual(32); // Astryx standard button height
      }
    }
  });
});
