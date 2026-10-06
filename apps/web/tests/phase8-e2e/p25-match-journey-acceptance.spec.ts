import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

import {
  installP25Fixtures,
  P25_READY_MATCH_PATH,
} from "./p25-browser-support";

const OUT = path.resolve(
  __dirname,
  "../../test-results/p25-match-journey-acceptance",
);
const PLAYER = "/players/steam/WiskyNINJA";

const targets = [
  { name: "390-mobile", width: 390, height: 844 },
  { name: "1024-tablet", width: 1024, height: 768 },
  { name: "1440-desktop", width: 1440, height: 900 },
] as const;

const themes = ["dark", "light"] as const;

type Target = (typeof targets)[number];
type Theme = (typeof themes)[number];

async function context(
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

  expect(dimensions.documentWidth, label).toBeLessThanOrEqual(
    dimensions.innerWidth + 1,
  );
  expect(dimensions.bodyWidth, label).toBeLessThanOrEqual(
    dimensions.innerWidth + 1,
  );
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

async function assertNoRawProductCopy(
  page: Page,
  label: string,
): Promise<void> {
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
    /match-p(?:20|25)-/i,
    /Item_(?:Weapon|Attach)_/i,
    /MATCH_NOT_FOUND/i,
    /\b(?:ready|pending|partial|stale)\b/i,
    /telemetry/i,
    /\bparser\b/i,
    /\bmetric\b/i,
  ]) {
    expect(exposed, label + ": exposed " + pattern).not.toMatch(pattern);
  }
}

async function assertReadyMatch(page: Page): Promise<void> {
  await expect(
    page.getByRole("heading", { name: "WiskyNINJA" }),
  ).toBeVisible();
  await expect(page.getByText("2위", { exact: true })).toBeVisible();

  const usedWeapons = page.getByRole("region", {
    name: "이 경기에서 사용한 무기",
  });
  await expect(usedWeapons).toBeVisible();
  await expect(
    usedWeapons.getByRole("link", { name: "M416 분석 보기" }),
  ).toBeVisible();
  await expect(
    usedWeapons.getByRole("link", { name: "AWM 분석 보기" }),
  ).toBeVisible();
  await expect(usedWeapons.getByText("3킬", { exact: true })).toBeVisible();
  await expect(usedWeapons.getByText("1킬", { exact: true })).toBeVisible();

  const body = await page.locator("body").innerText();
  expect(body).not.toContain("OtherPlayer");
  expect(body).not.toContain("match-p20-newest");
  expect(body).not.toContain("Item_Weapon_");
}

async function enterM416Analysis(page: Page): Promise<void> {
  await page.getByRole("link", { name: "M416 분석 보기" }).click();

  await page.waitForURL((url) => {
    return (
      url.pathname === PLAYER &&
      url.searchParams.get("weapon") === "Item_Weapon_HK416_C" &&
      url.searchParams.get("fromMatch") === "match-p20-newest" &&
      url.hash === "#weapons"
    );
  });

  const m416 = page.getByRole("button", { name: "M416 선택" });
  await expect(m416).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("link", { name: "경기로 돌아가기" }),
  ).toBeVisible();
}

test.describe("P25 Match journey production-build acceptance", () => {
  test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

  for (const target of targets) {
    for (const theme of themes) {
      test(
        target.name + " " + theme + ": Player -> Match -> M416 analysis -> Match",
        async ({ browser }) => {
          const ctx = await context(browser, target, theme);
          const page = await ctx.newPage();
          await installP25Fixtures(page);

          await page.goto(PLAYER, { waitUntil: "domcontentloaded" });
          const recentMatch = page
            .getByRole("region", { name: "최근 경기", exact: true })
            .getByRole("link", { name: /2위 .* 경기 상세 보기/ })
            .first();
          await expect(recentMatch).toBeVisible();
          await recentMatch.click();
          await page.waitForURL("**" + P25_READY_MATCH_PATH);

          await assertReadyMatch(page);
          await assertNoOverflow(
            page,
            target.name + "/" + theme + "/match",
          );
          await assertNoExternalImages(page);
          await assertNoRawProductCopy(
            page,
            target.name + "/" + theme + "/match",
          );
          await page.screenshot({
            path: path.join(
              OUT,
              "match-" + target.name + "-" + theme + ".png",
            ),
            fullPage: true,
          });

          await enterM416Analysis(page);
          await assertNoOverflow(
            page,
            target.name + "/" + theme + "/weapon-analysis",
          );
          await assertNoExternalImages(page);
          await assertNoRawProductCopy(
            page,
            target.name + "/" + theme + "/weapon-analysis",
          );
          await page.screenshot({
            path: path.join(
              OUT,
              "analysis-" + target.name + "-" + theme + ".png",
            ),
            fullPage: true,
          });

          await page
            .getByRole("link", { name: "경기로 돌아가기" })
            .click();
          await page.waitForURL("**" + P25_READY_MATCH_PATH);
          await assertReadyMatch(page);

          await ctx.close();
        },
      );
    }
  }

  test(
    "direct URL survives reload and browser back/forward preserves Match/weapon context",
    async ({ browser }) => {
      const ctx = await context(browser, targets[2], "dark");
      const page = await ctx.newPage();
      await installP25Fixtures(page);

      const response = await page.goto(P25_READY_MATCH_PATH, {
        waitUntil: "domcontentloaded",
      });
      expect(response?.status()).toBe(200);
      await assertReadyMatch(page);

      await page.reload({ waitUntil: "domcontentloaded" });
      await assertReadyMatch(page);

      await enterM416Analysis(page);

      await page.goBack({ waitUntil: "domcontentloaded" });
      expect(new URL(page.url()).pathname).toBe(P25_READY_MATCH_PATH);
      await assertReadyMatch(page);

      await page.goForward({ waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("button", { name: "M416 선택" }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(
        page.getByRole("link", { name: "경기로 돌아가기" }),
      ).toBeVisible();

      await ctx.close();
    },
  );

  for (const [state, matchId, copy] of [
    ["partial", "match-p25-partial", "확인된 경기 기록만 표시합니다."],
    ["stale", "match-p25-stale", "마지막으로 확인된 경기 기록을 표시합니다."],
    ["pending", "match-p25-pending", "경기 기록을 확인하고 있습니다."],
  ] as const) {
    test(
      state + ": truthful Match state without raw serving vocabulary",
      async ({ browser }) => {
        const ctx = await context(browser, targets[2], "dark");
        const page = await ctx.newPage();
        await installP25Fixtures(page);

        await page.goto(
          "/players/steam/WiskyNINJA/matches/" + matchId,
          { waitUntil: "domcontentloaded" },
        );
        await expect(page.getByText(copy, { exact: true })).toBeVisible();
        await assertNoOverflow(page, "state/" + state);
        await assertNoRawProductCopy(page, "state/" + state);

        await ctx.close();
      },
    );
  }

  test("not found: human Match error without raw error code", async ({
    browser,
  }) => {
    const ctx = await context(browser, targets[2], "dark");
    const page = await ctx.newPage();
    await installP25Fixtures(page);

    await page.goto(
      "/players/steam/WiskyNINJA/matches/match-p25-not-found",
      { waitUntil: "domcontentloaded" },
    );

    await expect(
      page.getByRole("alert").filter({
        hasText: "경기 기록을 찾을 수 없습니다.",
      }),
    ).toContainText("경기 기록을 찾을 수 없습니다.");
    await assertNoRawProductCopy(page, "state/not-found");
    await assertNoOverflow(page, "state/not-found");

    await ctx.close();
  });

  test("keyboard can enter used-weapon analysis and return with visible focus", async ({
    browser,
  }) => {
    const ctx = await context(browser, targets[2], "dark");
    const page = await ctx.newPage();
    await installP25Fixtures(page);

    await page.goto(P25_READY_MATCH_PATH, {
      waitUntil: "domcontentloaded",
    });

    const m416 = page.getByRole("link", { name: "M416 분석 보기" });
    await m416.focus();
    const m416Focus = await m416.evaluate((element) => {
      const style = getComputedStyle(element);
      return style.outlineStyle !== "none" || style.boxShadow !== "none";
    });
    expect(m416Focus).toBe(true);
    await page.keyboard.press("Enter");

    await page.waitForURL((url) => url.hash === "#weapons");
    const returnLink = page.getByRole("link", {
      name: "경기로 돌아가기",
    });
    await returnLink.focus();
    const returnFocus = await returnLink.evaluate((element) => {
      const style = getComputedStyle(element);
      return style.outlineStyle !== "none" || style.boxShadow !== "none";
    });
    expect(returnFocus).toBe(true);
    await page.keyboard.press("Enter");
    await page.waitForURL("**" + P25_READY_MATCH_PATH);

    await ctx.close();
  });

  test("reduced motion preserves Match and selected-weapon information", async ({
    browser,
  }) => {
    const snapshots: string[] = [];

    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      const ctx = await context(
        browser,
        targets[2],
        "dark",
        reducedMotion,
      );
      const page = await ctx.newPage();
      await installP25Fixtures(page);

      await page.goto(P25_READY_MATCH_PATH, {
        waitUntil: "domcontentloaded",
      });
      await assertReadyMatch(page);
      await enterM416Analysis(page);

      const snapshot = await page.evaluate(() => {
        const main = document.querySelector("main");
        const selected = document.querySelector(
          '[aria-label="M416 선택"][aria-pressed="true"]',
        );
        return JSON.stringify({
          text: main?.innerText.replace(/\s+/g, " ").trim() ?? "",
          selected: Boolean(selected),
          returnLink: Boolean(
            Array.from(document.querySelectorAll("a")).find(
              (link) => link.textContent?.trim() === "경기로 돌아가기",
            ),
          ),
        });
      });
      snapshots.push(snapshot);
      await ctx.close();
    }

    expect(snapshots[1]).toBe(snapshots[0]);
  });
});
