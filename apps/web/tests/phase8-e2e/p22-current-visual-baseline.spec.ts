import { test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { installP20Fixtures } from "./p20-browser-support";
import {
  installAccountVisualFixtures,
  installSignedOutAuthFixture,
} from "./p22-browser-support";

const ARTIFACT_DIR = path.resolve(__dirname, "../../test-results/p22-current-visual-baseline");
const PLAYER_PATH = "/players/steam/WiskyNINJA";
const DENSE_PATH = `${PLAYER_PATH}/statistics`;
const MISSING_MATCH_PATH = `${PLAYER_PATH}/matches/match-p20-newest`;

const targets = [
  { name: "390-mobile", width: 390, height: 844 },
  { name: "1024-tablet", width: 1024, height: 768 },
  { name: "1440-desktop", width: 1440, height: 900 },
] as const;

const themes = ["dark", "light"] as const;

type ThemeName = (typeof themes)[number];
type Target = (typeof targets)[number];

type SurfaceRecord = {
  surface: string;
  path: string;
  status: number | null;
  theme: ThemeName;
  viewport: { width: number; height: number };
  documentScrollWidth: number;
  documentScrollHeight: number;
  bodyScrollWidth: number;
  bodyScrollHeight: number;
  dataTheme: string | null;
  heading: string | null;
  bodyExcerpt: string;
  screenshot: string;
};

async function newAuditContext(
  browser: Browser,
  target: Target,
  theme: ThemeName,
): Promise<BrowserContext> {
  return browser.newContext({
    viewport: { width: target.width, height: target.height },
    colorScheme: theme,
    reducedMotion: "no-preference",
  });
}

async function collectSurface(
  page: Page,
  surface: string,
  routePath: string,
  target: Target,
  theme: ThemeName,
  screenshotName: string,
): Promise<SurfaceRecord> {
  const response = await page.goto(routePath, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(750);
  const details = await page.evaluate(() => {
    const firstHeading = document.querySelector("h1, h2, h3")?.textContent?.trim() ?? null;
    return {
      documentScrollWidth: document.documentElement.scrollWidth,
      documentScrollHeight: document.documentElement.scrollHeight,
      bodyScrollWidth: document.body?.scrollWidth ?? 0,
      bodyScrollHeight: document.body?.scrollHeight ?? 0,
      dataTheme: document.documentElement.getAttribute("data-theme"),
      heading: firstHeading,
      bodyExcerpt: (document.body?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 1200),
    };
  });

  const screenshot = path.join(ARTIFACT_DIR, screenshotName);
  await page.screenshot({ path: screenshot, fullPage: true });

  return {
    surface,
    path: routePath,
    status: response?.status() ?? null,
    theme,
    viewport: { width: target.width, height: target.height },
    ...details,
    screenshot,
  };
}

test.describe("P22 current visual baseline audit", () => {
  test.beforeAll(() => {
    mkdirSync(ARTIFACT_DIR, { recursive: true });
  });

  for (const target of targets) {
    for (const theme of themes) {
      test(`${target.name} ${theme}: capture every current major route`, async ({ browser }) => {
        const records: SurfaceRecord[] = [];

        const publicContext = await newAuditContext(browser, target, theme);
        const publicPage = await publicContext.newPage();
        await installP20Fixtures(publicPage);

        records.push(
          await collectSurface(
            publicPage,
            "home",
            "/",
            target,
            theme,
            `home-${target.name}-${theme}.png`,
          ),
        );

        records.push(
          await collectSurface(
            publicPage,
            "player",
            PLAYER_PATH,
            target,
            theme,
            `player-${target.name}-${theme}.png`,
          ),
        );

        records.push(
          await collectSurface(
            publicPage,
            "dense-statistics",
            DENSE_PATH,
            target,
            theme,
            `dense-${target.name}-${theme}.png`,
          ),
        );

        records.push(
          await collectSurface(
            publicPage,
            "match-detail-missing-route",
            MISSING_MATCH_PATH,
            target,
            theme,
            `match-detail-missing-${target.name}-${theme}.png`,
          ),
        );

        await publicContext.close();

        const accountContext = await newAuditContext(browser, target, theme);
        const accountPage = await accountContext.newPage();
        await installAccountVisualFixtures(accountPage);
        records.push(
          await collectSurface(
            accountPage,
            "account",
            "/account",
            target,
            theme,
            `account-${target.name}-${theme}.png`,
          ),
        );
        await accountContext.close();

        const authContext = await newAuditContext(browser, target, theme);
        const authPage = await authContext.newPage();
        await installSignedOutAuthFixture(authPage);

        records.push(
          await collectSurface(
            authPage,
            "login",
            "/login",
            target,
            theme,
            `login-${target.name}-${theme}.png`,
          ),
        );

        records.push(
          await collectSurface(
            authPage,
            "signup",
            "/signup",
            target,
            theme,
            `signup-${target.name}-${theme}.png`,
          ),
        );

        records.push(
          await collectSurface(
            authPage,
            "reset-password",
            "/reset-password",
            target,
            theme,
            `reset-password-${target.name}-${theme}.png`,
          ),
        );

        await authContext.close();

        const jsonPath = path.join(
          ARTIFACT_DIR,
          `baseline-${target.name}-${theme}.json`,
        );
        writeFileSync(jsonPath, JSON.stringify(records, null, 2) + "\n", "utf8");
      });
    }
  }
});
