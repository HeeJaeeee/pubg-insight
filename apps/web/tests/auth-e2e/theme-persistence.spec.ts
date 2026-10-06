import { expect, test, type Browser, type Page } from "@playwright/test";
import path from "node:path";

import { installP20Fixtures } from "../phase8-e2e/p20-browser-support";

const APP_ORIGIN = "http://127.0.0.1:3410";
const API_ORIGIN = "http://127.0.0.1:58027";
const EVIDENCE_DIR = path.resolve(__dirname, "../../../../.agent/evidence");
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required for the P27 theme persistence fixture");
}

interface DbClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
}

type DbClientConstructor = new (config: { connectionString: string }) => DbClient;
const { Client } = require("pg") as { Client: DbClientConstructor };

let db: DbClient;

async function proxyRouteToBackend(
  page: Page,
  pattern: string,
): Promise<void> {
  await page.route(pattern, async (route) => {
    if (page.isClosed()) return;
    const request = route.request();
    const url = new URL(request.url());
    try {
      const response = await route.fetch({
        url: `${API_ORIGIN}${url.pathname}${url.search}`,
        method: request.method(),
        headers: request.headers(),
        postData: request.postData() ?? undefined,
      });
      if (!page.isClosed()) {
        await route.fulfill({ response });
      }
    } catch {
      if (!page.isClosed()) await route.abort();
    }
  });
}

async function installThemeAcceptanceRoutes(page: Page): Promise<void> {
  await installP20Fixtures(page);
  await proxyRouteToBackend(page, "**/api/v1/me/**");
  await page.route("**/api/auth/get-session**", async (route) => {
    await route.continue();
  });
}

async function createVerifiedSession(
  page: Page,
): Promise<{ userId: string; email: string; credential: string }> {
  const runId = `theme-${Date.now().toString(36)}-${process.pid}`;
  const email = `${runId}@local.pubg-insight.test`;
  const credential = [runId, runId, "P27", "theme"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: "P27 Theme Persistence",
      email,
      password: credential,
      callbackURL: "/account", termsVersion: "2026-10-01", ageConfirmed: true,
    },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signup.status()).toBe(200);

  const body = (await signup.json()) as { user?: { id?: string } };
  const userId = body.user?.id;
  expect(userId).toBeTruthy();

  await db.query(
    'UPDATE auth."user" SET "emailVerified" = TRUE, "updatedAt" = NOW() WHERE id = $1',
    [userId],
  );

  await page.context().clearCookies();
  await signIn(page, email, credential);

  return { userId: userId!, email, credential };
}

async function signIn(
  page: Page,
  email: string,
  credential: string,
): Promise<void> {
  const signin = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password: credential },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signin.status()).toBe(200);
}

async function selectTheme(
  page: Page,
  label: "시스템" | "라이트" | "다크",
): Promise<void> {
  const radio = page.getByRole("radio", { name: label });
  if ((await radio.count()) > 0) {
    await radio.click();
    return;
  }
  await page.getByRole("button", { name: label }).click();
}

async function storedTheme(userId: string): Promise<string | undefined> {
  const row = await db.query<{ theme_mode: string }>(
    "SELECT theme_mode FROM app.account_preferences WHERE auth_subject = $1",
    [userId],
  );
  return row.rows[0]?.theme_mode;
}

async function expectStoredTheme(
  userId: string,
  mode: "system" | "light" | "dark",
): Promise<void> {
  await expect.poll(() => storedTheme(userId)).toBe(mode);
}

async function expectRootTheme(
  page: Page,
  mode: "system" | "light" | "dark",
): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.getAttribute("data-theme")),
    )
    .toBe(mode === "system" ? null : mode);
}

async function installThemeTransitionProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const values: Array<string | null> = [];
    Object.defineProperty(window, "__p27ThemeTransitions", {
      configurable: true,
      value: values,
    });

    const attributeObserver = new MutationObserver(() => {
      const root = document.documentElement;
      if (!root) return;
      const value = root.getAttribute("data-theme");
      if (values.at(-1) !== value) values.push(value);
    });

    const attach = () => {
      const root = document.documentElement;
      if (!root) return false;
      const value = root.getAttribute("data-theme");
      if (values.at(-1) !== value) values.push(value);
      attributeObserver.observe(root, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
      return true;
    };

    if (!attach()) {
      const documentObserver = new MutationObserver(() => {
        if (attach()) documentObserver.disconnect();
      });
      documentObserver.observe(document, {
        childList: true,
        subtree: true,
      });
    }
  });
}

async function transitions(page: Page): Promise<Array<string | null>> {
  return page.evaluate(
    () =>
      ((window as unknown as { __p27ThemeTransitions?: Array<string | null> })
        .__p27ThemeTransitions ?? []),
  );
}

async function expectNoOppositeThemeFlash(
  page: Page,
  oppositeMode: "light" | "dark",
): Promise<void> {
  expect(await transitions(page)).not.toContain(oppositeMode);
}

async function cleanupUser(userId: string): Promise<void> {
  await db.query("DELETE FROM app.saved_comparisons WHERE auth_subject = $1", [userId]);
  await db.query("DELETE FROM app.recent_player_searches WHERE auth_subject = $1", [userId]);
  await db.query("DELETE FROM app.player_favorites WHERE auth_subject = $1", [userId]);
  await db.query("DELETE FROM app.account_preferences WHERE auth_subject = $1", [userId]);
  await db.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
}

async function proveFreshContextRelogin(
  browser: Browser,
  email: string,
  credential: string,
): Promise<void> {
  const context = await browser.newContext({
    baseURL: APP_ORIGIN,
    colorScheme: "light",
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  try {
    await installThemeAcceptanceRoutes(page);
    await signIn(page, email, credential);
    await installThemeTransitionProbe(page);
    await page.goto("/account", { waitUntil: "domcontentloaded" });
    await expectRootTheme(page, "dark");
    await expectNoOppositeThemeFlash(page, "light");
  } finally {
    await context.close();
  }
}

test.describe.serial("P27 theme persistence and cross-product reflection", () => {
  test.beforeAll(async () => {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
  });

  test.afterAll(async () => {
    await db.end();
  });

  test.beforeEach(async ({ page }) => {
    await installThemeAcceptanceRoutes(page);
  });

  test("persists system/light/dark, reflects across the product, and has no explicit-theme flash", async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    const user = await createVerifiedSession(page);

    try {
      await page.goto("/account", { waitUntil: "domcontentloaded" });

      await selectTheme(page, "라이트");
      await expectStoredTheme(user.userId, "light");
      await expectRootTheme(page, "light");
      await page.screenshot({
        path: path.join(
          EVIDENCE_DIR,
          "2026-09-26-p27-10-theme-account-light-1440.png",
        ),
        fullPage: true,
      });

      await selectTheme(page, "시스템");
      await expectStoredTheme(user.userId, "system");
      await expectRootTheme(page, "system");

      await selectTheme(page, "다크");
      await expectStoredTheme(user.userId, "dark");
      await expectRootTheme(page, "dark");
      await page.screenshot({
        path: path.join(
          EVIDENCE_DIR,
          "2026-09-26-p27-10-theme-account-dark-1440.png",
        ),
        fullPage: true,
      });

      await installThemeTransitionProbe(page);

      const routes = [
        "/",
        "/players/steam/WiskyNINJA",
        "/players/steam/WiskyNINJA/statistics",
        "/account",
        "/login",
      ];

      for (const route of routes) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await expectRootTheme(page, "dark");
        await expectNoOppositeThemeFlash(page, "light");
      }

      await page.goto("/account", { waitUntil: "domcontentloaded" });
      await page.reload({ waitUntil: "domcontentloaded" });
      await expectRootTheme(page, "dark");
      await expectNoOppositeThemeFlash(page, "light");

      await proveFreshContextRelogin(
        browser,
        user.email,
        user.credential,
      );
    } finally {
      await cleanupUser(user.userId);
    }
  });
});
