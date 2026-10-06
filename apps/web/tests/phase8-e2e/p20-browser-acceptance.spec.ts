import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { installP20Fixtures } from "./p20-browser-support";

const ARTIFACT_DIR = path.resolve(__dirname, "../../test-results/p20-browser-acceptance");
const PLAYER_PATH = "/players/steam/WiskyNINJA";
const DENSE_PATH = `${PLAYER_PATH}/statistics`;

const targets = [
  { name: "390-mobile", width: 390, height: 844 },
  { name: "1024-tablet", width: 1024, height: 768 },
  { name: "1440-desktop", width: 1440, height: 900 },
] as const;

const themes = ["dark", "light"] as const;

async function assertNoPageOverflow(page: Page, label: string) {
  const dimensions = await page.evaluate(() => {
    const offenders = Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          className: typeof element.className === "string" ? element.className : "",
          role: element.getAttribute("data-p18-role"),
          object: element.getAttribute("data-object"),
          text: element.textContent?.trim().slice(0, 64) ?? "",
          left: Math.round(rect.left * 10) / 10,
          right: Math.round(rect.right * 10) / 10,
          width: Math.round(rect.width * 10) / 10,
        };
      })
      .filter(
        (item) =>
          item.width > 0 &&
          (item.left < -0.5 || item.right > window.innerWidth + 0.5)
      )
      .slice(0, 16);
    return {
      innerWidth: window.innerWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body?.scrollWidth ?? 0,
      offenders,
    };
  });
  expect(
    dimensions.documentScrollWidth,
    `${label} document overflow: ${JSON.stringify(dimensions)}`
  ).toBeLessThanOrEqual(dimensions.innerWidth + 1);
  expect(
    dimensions.bodyScrollWidth,
    `${label} body overflow: ${JSON.stringify(dimensions)}`
  ).toBeLessThanOrEqual(dimensions.innerWidth + 1);
}

async function assertNoExternalImageHotlinks(page: Page) {
  const external = await page.evaluate(() =>
    Array.from(document.images)
      .map((image) => image.currentSrc || image.src)
      .filter(Boolean)
      .filter((src) => {
        const url = new URL(src, window.location.href);
        return url.origin !== window.location.origin && url.protocol !== "data:";
      })
  );
  expect(external).toEqual([]);
}

async function assertUserFacingCopy(page: Page, label: string) {
  const exposed = await page.evaluate(() => {
    const text = document.body.innerText;
    const accessibilityText = Array.from(
      document.querySelectorAll<HTMLElement>("[aria-label], [title], img[alt]")
    )
      .flatMap((element) => [
        element.getAttribute("aria-label"),
        element.getAttribute("title"),
        element.getAttribute("alt"),
      ])
      .filter(Boolean)
      .join("\n");
    return `${text}\n${accessibilityText}`;
  });

  const forbidden = [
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
  ];

  for (const pattern of forbidden) {
    expect(exposed, `${label}: exposed ${pattern}`).not.toMatch(pattern);
  }
  expect(exposed, `${label}: decorative middle-dot copy remains`).not.toContain("·");
}

test.describe("P20 browser acceptance", () => {
  test.beforeAll(() => {
    mkdirSync(ARTIFACT_DIR, { recursive: true });
  });

  test.beforeEach(async ({ page }) => {
    await installP20Fixtures(page);
  });

  for (const target of targets) {
    for (const theme of themes) {
      test(`${target.name} ${theme}: simplified product surfaces`, async ({ page }) => {
        await page.setViewportSize({ width: target.width, height: target.height });
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "no-preference" });

        await page.goto("/");
        await expect(page.getByRole("textbox", { name: "플레이어 닉네임" })).toBeVisible();
        await expect(page.getByRole("img", { name: "M416 공식 렌더" }).first()).toBeVisible();
        await assertNoPageOverflow(page, `${target.name}/${theme}/home`);
        await assertNoExternalImageHotlinks(page);
        await assertUserFacingCopy(page, `${target.name}/${theme}/home`);
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `home-${target.name}-${theme}.png`),
          fullPage: true,
        });

        await page.goto(PLAYER_PATH);
        await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
        const season = page.getByRole("region", { name: "현재 시즌 요약" });
        await expect(season).toBeVisible();

        const modeTabs = season.getByRole("tablist", { name: "현재 시즌 모드 선택" });
        await expect(modeTabs).toBeVisible();
        const squad = modeTabs.getByRole("tab", { name: "스쿼드 3인칭" });
        const duo = modeTabs.getByRole("tab", { name: "듀오 3인칭" });
        await expect(squad).toHaveAttribute("aria-selected", "true");
        await duo.click();
        await expect(duo).toHaveAttribute("aria-selected", "true");
        await expect(season).toContainText("2경기");
        await expect(season).toContainText("3킬");
        const modeMotion = season.locator('[data-motion-category="spatial"][data-object-key="duo"]');
        await expect(modeMotion).toBeVisible();
        await expect(modeMotion).toHaveAttribute("data-motion-reduced", "false");

        const playerDisclosure = page.getByText("분석 기준", { exact: true }).first().locator("xpath=ancestor::details[1]");
        await expect(playerDisclosure).not.toHaveAttribute("open", "");
        await assertNoPageOverflow(page, `${target.name}/${theme}/player`);
        await assertNoExternalImageHotlinks(page);
        await assertUserFacingCopy(page, `${target.name}/${theme}/player`);
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `player-${target.name}-${theme}.png`),
          fullPage: true,
        });

        await page.goto(DENSE_PATH);
        await expect(page.getByRole("heading", { name: "상세 통계", exact: true })).toBeVisible();
        const denseSummary = page.getByText("분석 기준", { exact: true }).first();
        const denseDisclosure = denseSummary.locator("xpath=ancestor::details[1]");
        await expect(denseDisclosure).not.toHaveAttribute("open", "");
        await denseSummary.click();
        await expect(denseDisclosure).toHaveAttribute("open", "");
        await expect(page.getByRole("region", { name: "분석 기준 상세" })).toBeVisible();
        await expect(page.getByRole("table", { name: "최근 경기 배치 데이터" })).not.toContainText("match-");

        await assertNoPageOverflow(page, `${target.name}/${theme}/dense`);
        await assertNoExternalImageHotlinks(page);
        await assertUserFacingCopy(page, `${target.name}/${theme}/dense`);
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `dense-${target.name}-${theme}.png`),
          fullPage: true,
        });
      });
    }
  }

  test("reduced motion preserves direct-mode final state", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto(PLAYER_PATH);

    const season = page.getByRole("region", { name: "현재 시즌 요약" });
    const tabs = season.getByRole("tablist", { name: "현재 시즌 모드 선택" });
    const duo = tabs.getByRole("tab", { name: "듀오 3인칭" });
    await duo.click();

    await expect(duo).toHaveAttribute("aria-selected", "true");
    await expect(season).toContainText("2경기");
    await expect(season).toContainText("3킬");
    const modeMotion = season.locator('[data-motion-category="spatial"][data-object-key="duo"]');
    await expect(modeMotion).toBeVisible();
    await expect(modeMotion).toHaveAttribute("data-motion-reduced", "true");
  });
});
