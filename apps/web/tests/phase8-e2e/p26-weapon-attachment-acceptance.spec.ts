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
  "../../test-results/p26-weapon-attachment-acceptance",
);
const PLAYER = "/players/steam/WiskyNINJA";
const M416 = "Item_Weapon_HK416_C";
const AWM = "Item_Weapon_AWM_C";
const COMP = "Item_Attach_Weapon_Muzzle_Compensator_Large_C";
const FOREGRIP = "Item_Attach_Weapon_Lower_Foregrip_C";
const MATCH = "match-p20-newest";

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

async function assertNoRawProductCopy(page: Page, label: string): Promise<void> {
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
    /\b(?:ready|pending|partial|stale)\b/i,
    /telemetry/i,
    /\bparser\b/i,
    /\bmetric\b/i,
  ]) {
    expect(exposed, label + ": exposed " + pattern).not.toMatch(pattern);
  }
}

async function enterMatchM416(page: Page): Promise<void> {
  await page.goto(P25_READY_MATCH_PATH, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "M416 분석 보기" }).click();
  await page.waitForURL((url) =>
    url.pathname === PLAYER &&
    url.searchParams.get("weapon") === M416 &&
    url.searchParams.get("fromMatch") === MATCH &&
    url.hash === "#weapons",
  );
}

async function selectCompensator(page: Page): Promise<void> {
  const control = page.getByRole("button", {
    name: /총구 Compensator \(AR, DMR, S12K\)/,
  });
  await control.click();
  await page.waitForURL((url) =>
    url.pathname === PLAYER &&
    url.searchParams.get("weapon") === M416 &&
    url.searchParams.get("attachment") === COMP,
  );
  await expect(control).toHaveAttribute("aria-pressed", "true");
}

async function installAttachmentState(
  page: Page,
  state: "partial" | "stale",
): Promise<void> {
  await installP25Fixtures(page);
  await page.route(
    "**/api/v1/players/steam/WiskyNINJA/weapons/Item_Weapon_HK416_C/attachments",
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          platform: "steam",
          player_name: "WiskyNINJA",
          weapon_item_id: M416,
          state,
          provenance: {
            sample_size: 3,
            valid_match_count: 2,
            partial_match_count: 1,
            window_start: "2026-09-21T10:00:00Z",
            window_end: "2026-09-24T10:00:00Z",
            updated_at: "2026-09-24T10:05:00Z",
            parser_version: "1.0.0",
            metric_definition_version: "1.0.0",
          },
          attachments: [],
        }),
      });
    },
  );
}

test.describe("P26 Weapon/Attachment production-build acceptance", () => {
  test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

  for (const target of targets) {
    for (const theme of themes) {
      test(
        target.name + " " + theme + ": Match -> Weapon -> Attachment is responsive and refresh-safe",
        async ({ browser }) => {
          const ctx = await browserContext(browser, target, theme);
          const page = await ctx.newPage();
          await installP25Fixtures(page);

          await enterMatchM416(page);
          await selectCompensator(page);

          const selected = page.getByTestId("selected-attachment-analytics");
          await expect(selected).toContainText("Compensator");
          await expect(
            page.getByRole("link", { name: "경기로 돌아가기" }),
          ).toBeVisible();

          await page.reload({ waitUntil: "domcontentloaded" });
          await expect(
            page.getByRole("button", { name: /총구 Compensator \(AR, DMR, S12K\)/ }),
          ).toHaveAttribute("aria-pressed", "true");
          expect(new URL(page.url()).searchParams.get("fromMatch")).toBe(MATCH);

          await assertNoOverflow(page, target.name + "/" + theme);
          await assertNoExternalImages(page);
          await assertNoRawProductCopy(page, target.name + "/" + theme);
          await page.screenshot({
            path: path.join(OUT, target.name + "-" + theme + ".png"),
            fullPage: true,
          });

          await ctx.close();
        },
      );
    }
  }

  test("direct Player -> Weapon -> Attachment selection survives reload", async ({
    browser,
  }) => {
    const ctx = await browserContext(browser, targets[2], "dark");
    const page = await ctx.newPage();
    await installP25Fixtures(page);

    await page.goto(PLAYER, { waitUntil: "domcontentloaded" });
    const foregrip = page.getByRole("button", {
      name: /하단 Vertical Foregrip/,
    });
    await foregrip.click();
    await page.waitForURL((url) =>
      url.pathname === PLAYER &&
      url.searchParams.get("weapon") === M416 &&
      url.searchParams.get("attachment") === FOREGRIP &&
      !url.searchParams.has("fromMatch"),
    );

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("button", {
        name: /하단 Vertical Foregrip/,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("selected-attachment-analytics")).toContainText(
      "Vertical Foregrip",
    );

    await ctx.close();
  });

  test("browser Back/Forward restores Attachment context and Weapon change clears incompatible Attachment", async ({
    browser,
  }) => {
    const ctx = await browserContext(browser, targets[2], "dark");
    const page = await ctx.newPage();
    await installP25Fixtures(page);

    await enterMatchM416(page);
    await selectCompensator(page);

    await page.getByRole("button", { name: "AWM 선택" }).click();
    await page.waitForURL((url) =>
      url.pathname === PLAYER &&
      url.searchParams.get("weapon") === AWM &&
      url.searchParams.get("fromMatch") === MATCH &&
      !url.searchParams.has("attachment"),
    );
    await expect(
      page.getByRole("button", { name: "AWM 선택" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("link", { name: "경기로 돌아가기" }),
    ).toBeVisible();

    await page.goBack({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("button", { name: /총구 Compensator \(AR, DMR, S12K\)/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(new URL(page.url()).searchParams.get("attachment")).toBe(COMP);
    expect(new URL(page.url()).searchParams.get("fromMatch")).toBe(MATCH);

    await page.goForward({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("button", { name: "AWM 선택" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(new URL(page.url()).searchParams.has("attachment")).toBe(false);
    expect(new URL(page.url()).searchParams.get("fromMatch")).toBe(MATCH);

    await ctx.close();
  });

  for (const [state, copy] of [
    ["partial", "일부 경기의 파츠 기록만 반영했습니다."],
    ["stale", "마지막으로 확인된 파츠 분석 결과를 표시합니다."],
  ] as const) {
    test(state + ": attachment-only state is truthful without raw vocabulary", async ({
      browser,
    }) => {
      const ctx = await browserContext(browser, targets[2], "dark");
      const page = await ctx.newPage();
      await installAttachmentState(page, state);

      await page.goto(PLAYER + "?weapon=" + encodeURIComponent(M416) + "#weapons", {
        waitUntil: "domcontentloaded",
      });
      await expect(page.getByText(copy, { exact: true })).toBeVisible();
      await expect(
        page.getByText("현재 확인 가능한 파츠 기록이 없습니다.", {
          exact: true,
        }),
      ).toBeVisible();
      await assertNoRawProductCopy(page, "attachment-state/" + state);
      await assertNoOverflow(page, "attachment-state/" + state);

      await ctx.close();
    });
  }

  test("keyboard can select an Attachment and keeps visible focus semantics", async ({
    browser,
  }) => {
    const ctx = await browserContext(browser, targets[2], "dark");
    const page = await ctx.newPage();
    await installP25Fixtures(page);

    await enterMatchM416(page);
    const compensator = page.getByRole("button", {
      name: /총구 Compensator \(AR, DMR, S12K\)/,
    });
    await compensator.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(compensator).toBeFocused();
    const focusVisible = await compensator.evaluate((element) => {
      const style = getComputedStyle(element);
      return style.outlineStyle !== "none" || style.boxShadow !== "none";
    });
    expect(focusVisible).toBe(true);

    await page.keyboard.press("Enter");
    await page.waitForURL((url) => url.searchParams.get("attachment") === COMP);
    await expect(compensator).toHaveAttribute("aria-pressed", "true");

    await ctx.close();
  });

  test("reduced motion preserves selected Weapon/Attachment information", async ({
    browser,
  }) => {
    const snapshots: string[] = [];
    const url =
      PLAYER +
      "?weapon=" +
      encodeURIComponent(M416) +
      "&fromMatch=" +
      encodeURIComponent(MATCH) +
      "&attachment=" +
      encodeURIComponent(COMP) +
      "#weapons";

    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      const ctx = await browserContext(
        browser,
        targets[2],
        "dark",
        reducedMotion,
      );
      const page = await ctx.newPage();
      await installP25Fixtures(page);
      await page.goto(url, { waitUntil: "domcontentloaded" });

      const snapshot = await page.evaluate(() => {
        const main = document.querySelector("main");
        const selectedWeapon = document.querySelector(
          '[aria-label="M416 선택"][aria-pressed="true"]',
        );
        const selectedAttachment = document.querySelector(
          '[data-object="attachment-slot"][data-selected="true"]',
        );
        return JSON.stringify({
          text: main?.innerText.replace(/\s+/g, " ").trim() ?? "",
          selectedWeapon: Boolean(selectedWeapon),
          selectedAttachment: Boolean(selectedAttachment),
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
