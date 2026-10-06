import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import {
  cleanPhase8Fixture,
  installApiProxy,
  seedPhase8Fixture,
} from "./support";

const ARTIFACT_DIR = path.resolve(__dirname, "../../test-results/phase16-browser");

const targets = [
  { name: "390-mobile", width: 390, height: 844 },
  { name: "1024-tablet", width: 1024, height: 768 },
  { name: "1440-desktop", width: 1440, height: 900 },
] as const;

const themes = ["dark", "light"] as const;

test.describe("Phase 16 fresh browser acceptance screenshots", () => {
  test.beforeAll(() => {
    mkdirSync(ARTIFACT_DIR, { recursive: true });
    seedPhase8Fixture();
  });

  test.afterAll(() => cleanPhase8Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page);
  });

  for (const target of targets) {
    for (const theme of themes) {
      test(`${target.name} ${theme}: home/player/dense screenshots`, async ({ page }) => {
        await page.setViewportSize({ width: target.width, height: target.height });
        await page.emulateMedia({ colorScheme: theme });

        await page.goto("/");
        await expect(page.getByRole("heading", { name: "PUBG Insight" })).toBeAttached();
        await expect
          .poll(() =>
            page.evaluate(() =>
              getComputedStyle(document.documentElement).getPropertyValue("--color-canvas").trim()
            )
          )
          .toBe(theme === "dark" ? "#101214" : "#f4f3f1");
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `home-${target.name}-${theme}.png`),
          fullPage: true,
        });

        await page.goto("/players/steam/WiskyNINJA");
        await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
        await expect(page.getByRole("region", { name: "현재 시즌 요약" })).toBeVisible();
        await expect
          .poll(() =>
            page.evaluate(() =>
              getComputedStyle(document.documentElement).getPropertyValue("--color-canvas").trim()
            )
          )
          .toBe(theme === "dark" ? "#101214" : "#f4f3f1");

        const weapons = page.locator("#weapons");
        await weapons.scrollIntoViewIfNeeded();
        const weaponImage = page.getByRole("img", { name: "M416 공식 렌더" }).first();
        await expect(weaponImage).toBeVisible();
        await expect(weaponImage).toHaveAttribute("src", /\/assets\/weapons\/rich\/m416\.webp/);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `player-${target.name}-${theme}.png`),
          fullPage: true,
        });

        await page.goto("/players/steam/WiskyNINJA/statistics");
        await expect(page.getByRole("heading", { name: "상세 통계", exact: true })).toBeVisible();
        await expect(page.getByRole("region", { name: "분석 기준" })).toBeVisible();
        await expect
          .poll(() =>
            page.evaluate(() =>
              getComputedStyle(document.documentElement).getPropertyValue("--color-canvas").trim()
            )
          )
          .toBe(theme === "dark" ? "#101214" : "#f4f3f1");
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `dense-${target.name}-${theme}.png`),
          fullPage: true,
        });
      });
    }
  }
});
