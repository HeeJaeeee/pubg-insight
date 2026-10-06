import { test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { installP20Fixtures } from "./p20-browser-support";
import {
  installAccountVisualFixtures,
  installSignedOutAuthFixture,
} from "./p22-browser-support";

const ARTIFACT_DIR = path.resolve(__dirname, "../../test-results/p22-state-visual-baseline");
const PLAYER_PATH = "/players/steam/WiskyNINJA";
const DENSE_PATH = `${PLAYER_PATH}/statistics`;

const provenance = {
  sample_size: 3,
  valid_match_count: 2,
  partial_match_count: 1,
  window_start: "2026-09-21T10:00:00Z",
  window_end: "2026-09-24T10:00:00Z",
  updated_at: "2026-09-24T10:05:00Z",
  parser_version: "1.0.0",
  metric_definition_version: "1.0.0",
};

const basePlayer = {
  platform: "steam",
  account_id: "account.p22-state",
  player_name: "WiskyNINJA",
  state: "ready",
  discovered_match_count: 3,
  ready_match_count: 3,
  partial_match_count: 0,
  updated_at: "2026-09-24T10:05:00Z",
};

const baseWeapon = {
  provenance,
  weapon_item_id: "Item_Weapon_HK416_C",
  valid_match_count: 2,
  usage_match_count: 2,
  usage_rate: 1,
  kills: 4,
  damage: 520,
  average_placement_when_used: 4,
  top10_rate_when_used: 1,
};

type AuditRecord = {
  state: string;
  path: string;
  status: number | null;
  viewport: { width: number; height: number };
  documentScrollWidth: number;
  bodyScrollWidth: number;
  heading: string | null;
  bodyExcerpt: string;
  screenshot: string;
};

async function context(
  browser: Browser,
  width = 1440,
  height = 900,
): Promise<BrowserContext> {
  return browser.newContext({
    viewport: { width, height },
    colorScheme: "dark",
    reducedMotion: "no-preference",
  });
}

async function capture(
  page: Page,
  state: string,
  routePath: string,
  navigate = true,
): Promise<AuditRecord> {
  const response = navigate
    ? await page.goto(routePath, { waitUntil: "domcontentloaded" })
    : null;
  await page.waitForTimeout(900);
  const details = await page.evaluate(() => ({
    viewport: { width: window.innerWidth, height: window.innerHeight },
    documentScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body?.scrollWidth ?? 0,
    heading: document.querySelector("h1, h2, h3")?.textContent?.trim() ?? null,
    bodyExcerpt: (document.body?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 1800),
  }));
  const screenshot = path.join(ARTIFACT_DIR, `${state}.png`);
  await page.screenshot({ path: screenshot, fullPage: true });
  return {
    state,
    path: routePath,
    status: response?.status() ?? null,
    ...details,
    screenshot,
  };
}

async function installPlayerVariant(
  page: Page,
  variant: "pending" | "partial" | "stale" | "unknown" | "not-found" | "rate-limit" | "long-name",
): Promise<void> {
  await installP20Fixtures(page);

  const exactPlayer = "**/api/v1/players/steam/WiskyNINJA";
  const matchesPath = "**/api/v1/players/steam/WiskyNINJA/matches";
  const weaponsPath = "**/api/v1/players/steam/WiskyNINJA/weapons";
  const attachmentsPath = "**/api/v1/players/steam/WiskyNINJA/weapons/*/attachments";

  if (variant === "not-found" || variant === "rate-limit") {
    await page.route(exactPlayer, async (route) => {
      const detail =
        variant === "not-found"
          ? { code: "PLAYER_NOT_FOUND", message: "지정한 플레이어를 찾을 수 없습니다." }
          : { code: "RATE_LIMITED", message: "API 요청 한도를 초과했습니다.", retry_after: 30 };
      await route.fulfill({
        status: variant === "not-found" ? 404 : 429,
        contentType: "application/json",
        body: JSON.stringify({ detail }),
      });
    });
    return;
  }

  const state = variant === "pending" ? "pending" : variant === "partial" ? "partial" : variant === "stale" ? "stale" : "ready";
  const player = {
    ...basePlayer,
    player_name:
      variant === "long-name"
        ? "Extremely_Long_PUBG_Player_Name_For_Responsive_Audit"
        : basePlayer.player_name,
    state,
    ready_match_count: variant === "pending" ? 0 : variant === "partial" ? 2 : 3,
    partial_match_count: variant === "partial" ? 1 : 0,
  };

  await page.route(exactPlayer, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(player),
    });
  });

  if (variant === "pending") {
    const emptyProvenance = {
      ...provenance,
      sample_size: 0,
      valid_match_count: 0,
      partial_match_count: 0,
      window_start: null,
      window_end: null,
    };
    await page.route(matchesPath, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          platform: "steam",
          player_name: player.player_name,
          state: "pending",
          matches: [],
        }),
      });
    });
    await page.route(weaponsPath, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          platform: "steam",
          player_name: player.player_name,
          state: "pending",
          provenance: emptyProvenance,
          weapons: [],
        }),
      });
    });
    return;
  }

  if (variant === "partial" || variant === "stale") {
    const responseState = variant;
    await page.route(matchesPath, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          platform: "steam",
          player_name: player.player_name,
          state: responseState,
          matches: [
            {
              match_id: "match-state-ready",
              state: "ready",
              ended_at: "2026-09-24T10:00:00Z",
              placement: 2,
            },
            {
              match_id: "match-state-second",
              state: variant === "partial" ? "partial" : "ready",
              ended_at: "2026-09-23T10:00:00Z",
              placement: variant === "partial" ? null : 7,
            },
          ],
        }),
      });
    });
    await page.route(weaponsPath, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          platform: "steam",
          player_name: player.player_name,
          state: responseState,
          provenance,
          weapons: [{ ...baseWeapon, provenance }],
        }),
      });
    });
    await page.route(attachmentsPath, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          platform: "steam",
          player_name: player.player_name,
          weapon_item_id: "Item_Weapon_HK416_C",
          state: responseState,
          provenance,
          attachments: [],
        }),
      });
    });
    return;
  }

  if (variant === "unknown") {
    const unknownId = "Item_Weapon_CustomUnknownGun_C";
    await page.route(weaponsPath, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          platform: "steam",
          player_name: player.player_name,
          state: "ready",
          provenance: { ...provenance, sample_size: 1, valid_match_count: 1, partial_match_count: 0 },
          weapons: [
            {
              ...baseWeapon,
              weapon_item_id: unknownId,
              valid_match_count: 1,
              usage_match_count: 1,
              usage_rate: 1,
              average_placement_when_used: 1,
              top10_rate_when_used: 1,
            },
          ],
        }),
      });
    });
    await page.route(attachmentsPath, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          platform: "steam",
          player_name: player.player_name,
          weapon_item_id: unknownId,
          state: "ready",
          provenance,
          attachments: [],
        }),
      });
    });
  }
}

async function overrideAccountSession(page: Page, role: "user" | "admin"): Promise<void> {
  await page.route("**/api/auth/get-session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        session: {
          id: "session-current",
          token: "fixture-session-token",
          userId: "user-p22",
          expiresAt: "2026-10-25T00:00:00.000Z",
          createdAt: "2026-09-25T00:00:00.000Z",
          updatedAt: "2026-09-25T00:00:00.000Z",
        },
        user: {
          id: "user-p22",
          name: "P22 Audit User",
          email: "p22-audit@local.test",
          emailVerified: true,
          role,
          twoFactorEnabled: false,
          createdAt: "2026-09-20T00:00:00.000Z",
          updatedAt: "2026-09-25T00:00:00.000Z",
        },
      }),
    });
  });
}

test.describe("P22 applicable current-state visual baseline", () => {
  test.beforeAll(() => mkdirSync(ARTIFACT_DIR, { recursive: true }));

  test("Player and Dense state variants", async ({ browser }) => {
    const records: AuditRecord[] = [];

    for (const variant of ["pending", "partial", "stale", "unknown", "not-found", "rate-limit"] as const) {
      const ctx = await context(browser);
      const page = await ctx.newPage();
      await installPlayerVariant(page, variant);
      records.push(await capture(page, `player-${variant}`, PLAYER_PATH));
      if (variant === "partial" || variant === "stale" || variant === "unknown") {
        records.push(await capture(page, `dense-${variant}`, DENSE_PATH));
      }
      await ctx.close();
    }

    const longContext = await context(browser, 390, 844);
    const longPage = await longContext.newPage();
    await installPlayerVariant(longPage, "long-name");
    records.push(await capture(longPage, "player-long-name-390", PLAYER_PATH));
    await longContext.close();

    const comparisonContext = await context(browser);
    const comparisonPage = await comparisonContext.newPage();
    await installP20Fixtures(comparisonPage);
    await comparisonPage.goto(DENSE_PATH, { waitUntil: "domcontentloaded" });
    await comparisonPage.waitForTimeout(900);
    const weaponTable = comparisonPage.getByRole("table", { name: "무기 상세 통계" });
    const m416Row = weaponTable.getByRole("row").filter({ hasText: "M416" });
    const awmRow = weaponTable.getByRole("row").filter({ hasText: "AWM" });
    await m416Row.getByRole("button", { name: "비교에 추가" }).click();
    await awmRow.getByRole("button", { name: "비교에 추가" }).click();
    await comparisonPage.waitForTimeout(300);
    records.push(await capture(comparisonPage, "dense-comparison-two-weapons", DENSE_PATH, false));
    await comparisonContext.close();

    const savedContext = await context(browser);
    const savedPage = await savedContext.newPage();
    await installP20Fixtures(savedPage);
    await installAccountVisualFixtures(savedPage);
    await savedPage.route("**/api/v1/me/comparisons", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            {
              comparison_id: "comparison-p22",
              title: "M416 vs AWM",
              comparison_kind: "weapon",
              platform: "steam",
              account_id: "account.p20-browser",
              player_name: "WiskyNINJA",
              parent_weapon_item_id: null,
              item_ids: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
              created_at: "2026-09-25T00:00:00Z",
              updated_at: "2026-09-25T00:00:00Z",
            },
          ],
        }),
      });
    });
    records.push(await capture(savedPage, "dense-saved-comparison", DENSE_PATH));
    await savedContext.close();

    writeFileSync(
      path.join(ARTIFACT_DIR, "player-dense-states.json"),
      JSON.stringify(records, null, 2) + "\n",
      "utf8",
    );
  });

  test("Account and Auth state variants", async ({ browser }) => {
    const records: AuditRecord[] = [];

    const adminContext = await context(browser);
    const adminPage = await adminContext.newPage();
    await installAccountVisualFixtures(adminPage);
    await overrideAccountSession(adminPage, "admin");
    records.push(await capture(adminPage, "account-admin", "/account"));
    await adminContext.close();

    const emptyContext = await context(browser);
    const emptyPage = await emptyContext.newPage();
    await installAccountVisualFixtures(emptyPage);
    await emptyPage.route("**/api/v1/me/preferences", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ theme_mode: "system", default_player: null }),
      });
    });
    await emptyPage.route("**/api/v1/me/favorites", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [] }),
      });
    });
    await emptyPage.route("**/api/v1/me/history", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [] }),
      });
    });
    records.push(await capture(emptyPage, "account-empty", "/account"));
    await emptyContext.close();

    const twoFactorContext = await context(browser);
    const twoFactorPage = await twoFactorContext.newPage();
    await installSignedOutAuthFixture(twoFactorPage);
    await twoFactorPage.route("**/api/auth/sign-in/email", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ twoFactorRedirect: true }),
      });
    });
    await twoFactorPage.goto("/login", { waitUntil: "domcontentloaded" });
    await twoFactorPage.getByLabel("이메일").fill("p22-audit@local.test");
    await twoFactorPage.getByLabel("비밀번호").fill("P22-audit-passphrase-12345");
    await twoFactorPage.getByRole("button", { name: "로그인", exact: true }).click();
    await twoFactorPage.waitForTimeout(500);
    records.push(await capture(twoFactorPage, "login-two-factor", "/login", false));
    await twoFactorContext.close();

    const signupContext = await context(browser);
    const signupPage = await signupContext.newPage();
    await installSignedOutAuthFixture(signupPage);
    await signupPage.route("**/api/auth/sign-up/email", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: {
            id: "signup-p22",
            name: "P22 Signup",
            email: "signup-p22@local.test",
            emailVerified: false,
          },
        }),
      });
    });
    await signupPage.goto("/signup", { waitUntil: "domcontentloaded" });
    await signupPage.getByLabel("이름").fill("P22 Signup");
    await signupPage.getByLabel("이메일").fill("signup-p22@local.test");
    await signupPage.getByLabel("비밀번호").fill("P22-signup-passphrase-12345");
    await signupPage.getByRole("button", { name: "회원가입", exact: true }).click();
    await signupPage.waitForTimeout(500);
    records.push(await capture(signupPage, "signup-verification-pending", "/signup", false));
    await signupContext.close();

    const resetContext = await context(browser);
    const resetPage = await resetContext.newPage();
    await installSignedOutAuthFixture(resetPage);
    records.push(await capture(resetPage, "reset-confirm", "/reset-password?token=p22-fixture-token"));
    await resetContext.close();

    writeFileSync(
      path.join(ARTIFACT_DIR, "account-auth-states.json"),
      JSON.stringify(records, null, 2) + "\n",
      "utf8",
    );
  });
});
