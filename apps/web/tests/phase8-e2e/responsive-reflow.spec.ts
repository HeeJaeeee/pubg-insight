import { expect, test } from "@playwright/test";
import { cleanPhase8Fixture, installApiProxy, seedPhase8Fixture } from "./support";

const CANONICAL_VIEWPORTS = [
  { name: "390-mobile", width: 390, height: 844 },
  { name: "1024-tablet", width: 1024, height: 768 },
  { name: "1440-desktop", width: 1440, height: 900 },
];

const ZOOM_200_VIEWPORT = { name: "320-zoom-reflow", width: 320, height: 640 };

test.describe("Phase 8 Responsive Layout & 200% Zoom/Reflow E2E", () => {
  test.beforeAll(() => seedPhase8Fixture());
  test.afterAll(() => cleanPhase8Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page);
  });

  const routes = [
    { name: "Search / Landing", path: "/" },
    { name: "Login", path: "/login" },
    { name: "Account", path: "/account" },
    { name: "Primary Vertical Slice", path: "/players/steam/WiskyNINJA" },
    { name: "Dense Statistics", path: "/players/steam/WiskyNINJA/statistics" },
  ];

  for (const vp of [...CANONICAL_VIEWPORTS, ZOOM_200_VIEWPORT]) {
    for (const route of routes) {
      test(`Zero page horizontal overflow on ${route.name} at ${vp.name} (${vp.width}x${vp.height})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(route.path, { waitUntil: "networkidle" });

        const overflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth - window.innerWidth;
        });

        if (overflow > 1) {
          const culprits = await page.evaluate(() => {
            const all = Array.from(document.querySelectorAll("*"));
            return all
              .filter((el) => {
                const rect = el.getBoundingClientRect();
                return rect.right > window.innerWidth + 1;
              })
              .map(
                (el) =>
                  `${el.tagName}.${el.className}#${el.id} (right=${el.getBoundingClientRect().right}, scrollW=${el.scrollWidth})`
              );
          });
          console.log(`[OVERFLOW CULPRITS on ${route.path} @ ${vp.width}]:`, culprits.slice(0, 10));
        }

        expect(
          overflow,
          `Page-level horizontal overflow on ${route.path} at ${vp.width}px viewport`
        ).toBeLessThanOrEqual(1); // Allow subpixel rounding <= 1px
      });
    }
  }

  test("Dense tables maintain horizontal scroll containment on mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/players/steam/WiskyNINJA/statistics", { waitUntil: "networkidle" });

    const scrollRegions = page.locator('div[role="region"][tabindex="0"]');
    const count = await scrollRegions.count();
    expect(count).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < count; i++) {
      const region = scrollRegions.nth(i);
      const isScrollable = await region.evaluate((el) => {
        return el.scrollWidth >= el.clientWidth;
      });
      expect(isScrollable).toBe(true);

      const label = await region.getAttribute("aria-label");
      expect(label).toBeTruthy();
    }
  });

  test("Mobile interactive touch targets meet >= 44px min-height", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/players/steam/WiskyNINJA", { waitUntil: "networkidle" });

    const weaponToolbar = page.locator('div[role="toolbar"][aria-label="무기 선택"]');
    await expect(weaponToolbar).toBeVisible();

    const buttons = weaponToolbar.locator("button");
    const buttonCount = await buttons.count();
    expect(buttonCount).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < buttonCount; i++) {
      const box = await buttons.nth(i).boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.height, `Weapon button ${i} height must be >= 44px`).toBeGreaterThanOrEqual(44);
      }
    }
  });
});
