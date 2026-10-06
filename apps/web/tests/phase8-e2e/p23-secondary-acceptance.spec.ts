import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { installP20Fixtures } from "./p20-browser-support";
import {
  installAccountVisualFixtures,
  installSignedOutAuthFixture,
} from "./p22-browser-support";

const OUT = path.resolve(__dirname, "../../test-results/p23-secondary-acceptance");
const PLAYER = "/players/steam/WiskyNINJA";
const DENSE = PLAYER + "/statistics";

const targets = [
  { name: "390-mobile", width: 390, height: 844 },
  { name: "1024-tablet", width: 1024, height: 768 },
  { name: "1440-desktop", width: 1440, height: 900 },
] as const;
const themes = ["dark", "light"] as const;

const frozenCopy = [
  "Theme & Default Player",
  "Theme Preference",
  "Default Player",
  "Clear Default",
  "No default player set",
  "Favorite Players",
  "No favorite players saved yet",
  "Remove (삭제)",
  "Recent Search History",
  "No recent searches",
  "Clear History",
  "2FA",
  "impersonation",
];

type Target = (typeof targets)[number];
type Theme = (typeof themes)[number];

type RecordRow = {
  surface: string;
  path: string;
  width: number;
  documentWidth: number;
  bodyWidth: number;
  layout: string | null;
  sharedShell: boolean;
  heading: string | null;
};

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

async function audit(
  page: Page,
  surface: string,
  routePath: string,
  target: Target,
  theme: Theme,
): Promise<RecordRow> {
  const response = await page.goto(routePath, { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  await page.waitForTimeout(650);

  const row = await page.evaluate(({ surface, routePath, width }) => ({
    surface,
    path: routePath,
    width,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
    layout: document.querySelector("main")?.getAttribute("data-p23-layout") ?? null,
    sharedShell: Boolean(document.querySelector('[data-p18-role="shared-shell"]')),
    heading: document.querySelector("h1,h2,h3")?.textContent?.trim() ?? null,
  }), { surface, routePath, width: target.width });

  expect(row.sharedShell).toBe(true);
  expect(row.documentWidth).toBeLessThanOrEqual(target.width + 1);
  expect(row.bodyWidth).toBeLessThanOrEqual(target.width + 1);

  const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  for (const copy of frozenCopy) {
    expect(body).not.toContain(copy);
  }

  await page.screenshot({
    path: path.join(OUT, `${surface}-${target.name}-${theme}.png`),
    fullPage: true,
  });

  return row;
}

test.describe("P23 secondary-surface whole-shell acceptance", () => {
  test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

  for (const target of targets) {
    for (const theme of themes) {
      test(`${target.name} ${theme}: secondary + primary shell matrix`, async ({ browser }) => {
        const rows: RecordRow[] = [];

        const accountContext = await context(browser, target, theme);
        const accountPage = await accountContext.newPage();
        await installAccountVisualFixtures(accountPage);
        rows.push(await audit(accountPage, "account", "/account", target, theme));
        expect(rows.at(-1)?.layout).toBe("account");
        await accountContext.close();

        const authContext = await context(browser, target, theme);
        const authPage = await authContext.newPage();
        await installSignedOutAuthFixture(authPage);
        for (const [surface, routePath] of [
          ["login", "/login"],
          ["signup", "/signup"],
          ["reset-password", "/reset-password"],
        ] as const) {
          rows.push(await audit(authPage, surface, routePath, target, theme));
          expect(rows.at(-1)?.layout).toBe("auth");
        }
        await authContext.close();

        const publicContext = await context(browser, target, theme);
        const publicPage = await publicContext.newPage();
        await installP20Fixtures(publicPage);
        for (const [surface, routePath] of [
          ["home", "/"],
          ["player", PLAYER],
          ["dense", DENSE],
        ] as const) {
          rows.push(await audit(publicPage, surface, routePath, target, theme));
        }
        await publicContext.close();

        writeFileSync(
          path.join(OUT, `matrix-${target.name}-${theme}.json`),
          JSON.stringify(rows, null, 2) + "\n",
          "utf8",
        );
      });
    }
  }

  test("reduced motion preserves secondary-surface information", async ({ browser }) => {
    const target = targets[2];
    const routes = [
      ["account", "/account", true],
      ["login", "/login", false],
      ["signup", "/signup", false],
      ["reset-password", "/reset-password", false],
    ] as const;

    for (const [surface, routePath, signedIn] of routes) {
      const bodies: string[] = [];
      for (const reducedMotion of ["no-preference", "reduce"] as const) {
        const ctx = await context(browser, target, "dark", reducedMotion);
        const page = await ctx.newPage();
        if (signedIn) {
          await installAccountVisualFixtures(page);
        } else {
          await installSignedOutAuthFixture(page);
        }
        await page.goto(routePath, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(500);
        expect(await page.locator('[data-p18-role="shared-shell"]').count()).toBe(1);
        bodies.push((await page.locator("body").innerText()).replace(/\s+/g, " ").trim());
        await ctx.close();
      }
      expect(bodies[1], surface).toBe(bodies[0]);
    }
  });

  test("keyboard entry reaches skip target and Auth controls with visible focus", async ({ browser }) => {
    const ctx = await context(browser, targets[2], "dark");
    const page = await ctx.newPage();
    await installSignedOutAuthFixture(page);
    await page.goto("/login", { waitUntil: "domcontentloaded" });

    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.getAttribute("href"))).toBe("#main-content");
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.id)).toBe("main-content");

    const seen = new Set<string>();
    for (let i = 0; i < 16; i += 1) {
      await page.keyboard.press("Tab");
      const token = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return "";
        return el.id || el.textContent?.trim() || el.getAttribute("aria-label") || "";
      });
      if (token) seen.add(token);
    }
    expect(seen.has("signin-email")).toBe(true);
    expect(seen.has("signin-password")).toBe(true);

    await page.locator("#signin-email").focus();
    const focusStyle = await page.locator("#signin-email").evaluate((el) => {
      const style = getComputedStyle(el);
      return { outline: style.outlineStyle, boxShadow: style.boxShadow };
    });
    expect(focusStyle.outline !== "none" || focusStyle.boxShadow !== "none").toBe(true);

    await ctx.close();
  });
});
