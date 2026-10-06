import { expect, test, type Page } from "@playwright/test";
import {
  cleanPhase8Fixture,
  installApiProxy,
  seedPhase8Fixture,
} from "../phase8-e2e/support";

const targets = [
  { name: "390-mobile", width: 390, height: 844 },
  { name: "1024-tablet", width: 1024, height: 768 },
  { name: "1440-desktop", width: 1440, height: 900 },
] as const;

const routes = [
  { name: "home", path: "/" },
  { name: "player", path: "/players/steam/WiskyNINJA" },
  { name: "dense", path: "/players/steam/WiskyNINJA/statistics" },
] as const;

async function assertNoPageOverflow(page: Page, label: string) {
  const geometry = await page.evaluate(() => {
    const offenders = Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          className:
            typeof element.className === "string" ? element.className : "",
          parentClass:
            element.parentElement &&
            typeof element.parentElement.className === "string"
              ? element.parentElement.className
              : "",
          text: element.textContent?.trim().slice(0, 48) ?? "",
          p18Role: element.getAttribute("data-p18-role"),
          object: element.getAttribute("data-object"),
          left: Math.round(rect.left * 10) / 10,
          right: Math.round(rect.right * 10) / 10,
          width: Math.round(rect.width * 10) / 10,
        };
      })
      .filter(
        (item) =>
          item.width > 0 &&
          (item.left < -0.5 || item.right > window.innerWidth + 0.5),
      )
      .slice(0, 20);

    return {
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      offenders,
    };
  });

  expect(
    geometry.scrollWidth - geometry.innerWidth,
    `${label} document overflow: ${JSON.stringify(geometry)}`,
  ).toBeLessThanOrEqual(0);
}

async function assertNoExternalImageHotlinks(page: Page) {
  const external = await page.evaluate(() =>
    Array.from(document.images)
      .map((image) => image.currentSrc || image.src)
      .filter(Boolean)
      .filter((src) => {
        const url = new URL(src, window.location.href);
        return url.origin !== window.location.origin && url.protocol !== "data:";
      }),
  );
  expect(external).toEqual([]);
}

test.describe("P18 responsive runtime acceptance", () => {
  test.beforeAll(() => seedPhase8Fixture());
  test.afterAll(() => cleanPhase8Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page);
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  });

  for (const target of targets) {
    test(`${target.name}: Home/Player/Dense stay contained and local-image only`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: target.width, height: target.height });

      for (const route of routes) {
        await page.goto(route.path);

        if (route.name === "home") {
          const search = page.getByRole("textbox", { name: "플레이어 닉네임" });
          await expect(search).toBeVisible();
          const searchBox = await search.boundingBox();
          expect(searchBox).not.toBeNull();
          expect(searchBox!.height).toBeGreaterThanOrEqual(44);
        } else if (route.name === "player") {
          await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
          await expect(page.locator('[data-p18-role="shared-shell"]')).toBeVisible();
        } else {
          await expect(
            page.getByRole("heading", { name: "상세 통계", exact: true }),
          ).toBeVisible();
          await expect(page.locator('[data-p18-role="dense-secondary"]')).toBeVisible();
        }

        await assertNoPageOverflow(page, `${target.name}/${route.name}`);
        await assertNoExternalImageHotlinks(page);
      }

      const topbar = page.locator("header").first();
      const shellStyle = await topbar.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          backdropFilter: style.backdropFilter,
          backgroundColor: style.backgroundColor,
        };
      });
      expect(shellStyle.backdropFilter).toBe("none");
      expect(shellStyle.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    });
  }
});
