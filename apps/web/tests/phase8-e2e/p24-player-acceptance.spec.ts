import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

import { installP20Fixtures } from "./p20-browser-support";
import {
  installP24PlayerVariant,
  p24VariantPlayerName,
} from "./p24-browser-support";

const OUT = path.resolve(__dirname, "../../test-results/p24-player-acceptance");
const PLAYER = "/players/steam/WiskyNINJA";

const targets = [
  { name: "390-mobile", width: 390, height: 844 },
  { name: "1024-tablet", width: 1024, height: 768 },
  { name: "1440-desktop", width: 1440, height: 900 },
] as const;

const themes = ["dark", "light"] as const;

type Target = (typeof targets)[number];
type Theme = (typeof themes)[number];

async function browserContext(
  browser: Browser,
  target: Target,
  theme: Theme,
  reducedMotion: "reduce" | "no-preference" = "no-preference",
): Promise<BrowserContext> {
  return browser.newContext({
    viewport: { width: target.width, height: target.height },
    colorScheme: theme,
    reducedMotion,
  });
}

async function assertNoOverflow(page: Page, label: string): Promise<void> {
  const dimensions = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
  }));
  expect(dimensions.documentWidth, label).toBeLessThanOrEqual(dimensions.innerWidth + 1);
  expect(dimensions.bodyWidth, label).toBeLessThanOrEqual(dimensions.innerWidth + 1);
}

async function assertNoExternalImages(page: Page): Promise<void> {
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

async function assertNoDeveloperCopy(page: Page, label: string): Promise<void> {
  const exposed = await page.evaluate(() => {
    const text = document.body.innerText;
    const accessibility = Array.from(
      document.querySelectorAll<HTMLElement>("[aria-label], [title], img[alt]"),
    )
      .flatMap((element) => [
        element.getAttribute("aria-label"),
        element.getAttribute("title"),
        element.getAttribute("alt"),
      ])
      .filter(Boolean)
      .join("\n");
    return text + "\n" + accessibility;
  });

  for (const pattern of [
    /division\.bro\.official/i,
    /RECENT FORM/i,
    /\b(?:ready|pending|partial|stale)\b/i,
    /\bcache(?:d)?\b|캐시/i,
    /telemetry/i,
    /\bparser\b/i,
    /\bmetric\b/i,
    /\bUNKNOWN\b/i,
    /Item_(?:Weapon|Attach)_/i,
    /PLAYER_NOT_FOUND|RATE_LIMITED|UPSTREAM_UNAVAILABLE/i,
    /match-p(?:20|24)-/i,
  ]) {
    expect(exposed, label + ": exposed " + pattern).not.toMatch(pattern);
  }
}

async function assertPlayerValue(page: Page, expectedName: string): Promise<void> {
  await expect(page.getByRole("heading", { name: expectedName })).toBeVisible();
  await expect(page.getByLabel("플랫폼 steam")).toBeVisible();

  await expect(page.getByRole("region", { name: "현재 시즌 요약" })).toBeVisible();
  await expect(page.getByRole("region", { name: "랭크 요약" })).toBeVisible();
  await expect(page.getByRole("region", { name: "누적 요약" })).toBeVisible();

  const trend = page.getByRole("region", { name: "최근 경기 흐름" });
  await expect(trend).toBeVisible();
  await expect(trend.getByRole("img", { name: "최근 경기 배치 흐름" })).toBeVisible();
  await expect(trend.getByRole("list", { name: "최근 경기 흐름 데이터" })).toHaveCount(1);

  await expect(page.getByRole("region", { name: "최근 경기", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "플레이어 분석 바로가기" })).toBeVisible();
  await expect(page.getByRole("link", { name: "무기 인사이트 보기" })).toHaveAttribute("href", "#weapons");
  await expect(page.getByRole("link", { name: "상세 통계 보기" })).toHaveAttribute(
    "href",
    /\/statistics$/,
  );
  await expect(page.getByRole("button", { name: "M416 선택" })).toBeVisible();
}

test.describe("P24 Search and Player Overview acceptance", () => {
  test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

  for (const target of targets) {
    for (const theme of themes) {
      test(`${target.name} ${theme}: anonymous Home -> Search -> Player`, async ({ browser }) => {
        const ctx = await browserContext(browser, target, theme);
        const page = await ctx.newPage();
        await installP20Fixtures(page);

        await page.goto("/", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("textbox", { name: "플레이어 닉네임" })).toBeVisible();
        await assertNoOverflow(page, `${target.name}/${theme}/home`);
        await assertNoExternalImages(page);
        await page.screenshot({
          path: path.join(OUT, `home-${target.name}-${theme}.png`),
          fullPage: true,
        });

        await page.getByRole("combobox", { name: "플랫폼" }).selectOption("steam");
        await page.getByRole("textbox", { name: "플레이어 닉네임" }).fill("WiskyNINJA");
        await page.getByRole("button", { name: "검색" }).click();
        await page.waitForURL("**/players/steam/WiskyNINJA");

        await assertPlayerValue(page, "WiskyNINJA");
        await assertNoOverflow(page, `${target.name}/${theme}/player`);
        await assertNoExternalImages(page);
        await assertNoDeveloperCopy(page, `${target.name}/${theme}/player`);

        const flowData = page.getByRole("list", { name: "최근 경기 흐름 데이터" });
        await expect(flowData.locator("li")).toHaveCount(3);
        expect(await flowData.textContent()).not.toContain("match-p20");

        await page.screenshot({
          path: path.join(OUT, `player-${target.name}-${theme}.png`),
          fullPage: true,
        });

        await ctx.close();
      });
    }
  }

  for (const variant of ["sparse", "partial", "stale", "long-name"] as const) {
    test(`${variant}: truthful Player state`, async ({ browser }) => {
      const target = variant === "long-name" ? targets[0] : targets[2];
      const ctx = await browserContext(browser, target, "dark");
      const page = await ctx.newPage();
      await installP24PlayerVariant(page, variant);

      const playerName = p24VariantPlayerName(variant);
      await page.goto(`/players/steam/${encodeURIComponent(playerName)}`, {
        waitUntil: "domcontentloaded",
      });
      await assertPlayerValue(page, playerName);
      await assertNoOverflow(page, `variant/${variant}`);
      await assertNoDeveloperCopy(page, `variant/${variant}`);

      if (variant === "sparse") {
        await expect(page.getByText("배치 정보 1/1경기")).toBeVisible();
      }
      if (variant === "partial") {
        await expect(page.getByText("일부 경기 기록을 제외하고 분석했습니다. 3/4경기 반영", { exact: true })).toBeVisible();
        await expect(page.getByText("배치 정보 3/4경기")).toBeVisible();
      }
      if (variant === "stale") {
        await expect(page.getByText(/최신 기록을 확인하지 못해 마지막 분석 결과를 표시합니다/)).toBeVisible();
      }

      await page.screenshot({
        path: path.join(OUT, `player-${variant}-${target.name}-dark.png`),
        fullPage: true,
      });

      await ctx.close();
    });
  }

  test("reduced motion preserves Player information and next actions", async ({ browser }) => {
    const snapshots: string[] = [];

    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      const ctx = await browserContext(browser, targets[2], "dark", reducedMotion);
      const page = await ctx.newPage();
      await installP20Fixtures(page);
      await page.goto(PLAYER, { waitUntil: "domcontentloaded" });
      await assertPlayerValue(page, "WiskyNINJA");

      const relevant = await page.evaluate(() => {
        const main = document.querySelector("main");
        return main?.innerText.replace(/\s+/g, " ").trim() ?? "";
      });
      snapshots.push(relevant);
      await ctx.close();
    }

    expect(snapshots[1]).toBe(snapshots[0]);
  });

  test("keyboard can submit Home search and activate Player next actions with visible focus", async ({
    browser,
  }) => {
    const ctx = await browserContext(browser, targets[2], "dark");
    const page = await ctx.newPage();
    await installP20Fixtures(page);

    await page.goto("/", { waitUntil: "domcontentloaded" });
    const playerInput = page.getByRole("textbox", { name: "플레이어 닉네임" });
    await playerInput.focus();
    await page.keyboard.type("WiskyNINJA");

    const searchButton = page.getByRole("button", { name: "검색" });
    await searchButton.focus();
    const searchFocus = await searchButton.evaluate((element) => {
      const style = getComputedStyle(element);
      return style.outlineStyle !== "none" || style.boxShadow !== "none";
    });
    expect(searchFocus).toBe(true);
    await page.keyboard.press("Enter");
    await page.waitForURL("**/players/steam/WiskyNINJA");

    const weaponLink = page.getByRole("link", { name: "무기 인사이트 보기" });
    await weaponLink.focus();
    const weaponFocus = await weaponLink.evaluate((element) => {
      const style = getComputedStyle(element);
      return style.outlineStyle !== "none" || style.boxShadow !== "none";
    });
    expect(weaponFocus).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#weapons$/);

    const denseLink = page.getByRole("link", { name: "상세 통계 보기" });
    await denseLink.focus();
    await page.keyboard.press("Enter");
    await page.waitForURL("**/players/steam/WiskyNINJA/statistics");

    await ctx.close();
  });
});
