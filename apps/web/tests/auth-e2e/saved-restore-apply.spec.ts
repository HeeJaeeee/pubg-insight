import { expect, test, type Page } from "@playwright/test";

import { installP20Fixtures } from "../phase8-e2e/p20-browser-support";

const APP_ORIGIN = "http://127.0.0.1:3410";
const API_ORIGIN = "http://127.0.0.1:58027";
const CURRENT_ACCOUNT_ID = "account.p20-browser";
const CURRENT_PLAYER_NAME = "WiskyNINJA";
const DATABASE_URL: string = (() => {
  const value = process.env.DATABASE_URL;
  if (!value) {
    throw new Error("DATABASE_URL is required for the P28 restore fixture");
  }
  return value;
})();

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
let insertedCurrentPlayer = false;

async function installRoutes(page: Page): Promise<void> {
  await installP20Fixtures(page);
  await page.route("**/api/v1/me/**", async (route) => {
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
      if (!page.isClosed()) await route.fulfill({ response });
    } catch {
      if (!page.isClosed()) await route.abort();
    }
  });
  await page.route("**/api/auth/get-session**", async (route) => {
    await route.continue();
  });
}

async function createVerifiedUser(
  page: Page,
  prefix: string,
): Promise<{ userId: string; email: string; credential: string }> {
  const runId = `${prefix}-${Date.now().toString(36)}-${process.pid}`;
  const email = `${runId}@local.pubg-insight.test`;
  const credential = [runId, runId, "P28", "restore-apply"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: `P28 ${prefix}`,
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

  return { userId: userId!, email, credential };
}

async function signIn(
  page: Page,
  email: string,
  credential: string,
): Promise<void> {
  await page.context().clearCookies();
  const response = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password: credential },
    headers: { Origin: APP_ORIGIN },
  });
  expect(response.status()).toBe(200);
}

async function serviceToken(page: Page): Promise<string> {
  const response = await page.request.get("/api/auth/token");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { token?: string };
  expect(body.token).toBeTruthy();
  return body.token!;
}

async function createSavedComparison(
  page: Page,
  token: string,
  payload: { title: string; itemIds: string[] },
): Promise<{ comparison_id: string }> {
  const response = await page.request.post(`${API_ORIGIN}/api/v1/me/comparisons`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      title: payload.title,
      comparison_kind: "weapon",
      platform: "steam",
      account_id: CURRENT_ACCOUNT_ID,
      parent_weapon_item_id: null,
      item_ids: payload.itemIds,
    },
  });
  expect(response.status()).toBe(200);
  return response.json();
}

async function cleanupSubject(userId: string): Promise<void> {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    await client.query("DELETE FROM app.saved_comparisons WHERE auth_subject = $1", [userId]);
    await client.query("DELETE FROM app.recent_player_searches WHERE auth_subject = $1", [userId]);
    await client.query("DELETE FROM app.player_favorites WHERE auth_subject = $1", [userId]);
    await client.query("DELETE FROM app.account_preferences WHERE auth_subject = $1", [userId]);
    await client.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
  } finally {
    await client.end();
  }
}

test.describe.serial("P28 saved-comparison reopen/apply (R03 -> ACC-18)", () => {
  test.beforeAll(async () => {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();

    const existing = await db.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM app.players WHERE platform = 'steam' AND account_id = $1",
      [CURRENT_ACCOUNT_ID],
    );
    if (existing.rows[0]?.count === 0) {
      await db.query(
        "INSERT INTO app.players (platform, account_id, player_name, updated_at) VALUES ('steam', $1, $2, NOW())",
        [CURRENT_ACCOUNT_ID, CURRENT_PLAYER_NAME],
      );
      insertedCurrentPlayer = true;
    }
  });

  test.afterAll(async () => {
    if (insertedCurrentPlayer) {
      await db.query(
        "DELETE FROM app.players WHERE platform = 'steam' AND account_id = $1",
        [CURRENT_ACCOUNT_ID],
      );
    }
    await db.end();
  });

  test.beforeEach(async ({ page }) => {
    await installRoutes(page);
  });

  test("restores a saved recipe into the live matrix across reload", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const owner = await createVerifiedUser(page, "restore-owner");
    try {
      await signIn(page, owner.email, owner.credential);
      const token = await serviceToken(page);
      await createSavedComparison(page, token, {
        title: "Restore journey recipe",
        itemIds: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
      });

      await page.goto("/players/steam/WiskyNINJA/statistics", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByRole("table", { name: "무기 상세 통계" })
      ).toBeVisible();
      await expect(
        page.getByRole("table", { name: "무기 비교" })
      ).toHaveCount(0);

      await page
        .getByRole("button", { name: "Restore journey recipe 불러오기" })
        .click();
      await expect(page.getByText("저장된 비교를 적용했습니다.")).toBeVisible();
      const comparisonTable = page.getByRole("table", { name: "무기 비교" });
      await expect(comparisonTable).toBeVisible();
      await expect(comparisonTable.getByRole("columnheader")).toHaveCount(3);

      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("table", { name: "무기 상세 통계" })
      ).toBeVisible();
      await expect(
        page.getByRole("table", { name: "무기 비교" })
      ).toHaveCount(0);

      await page
        .getByRole("button", { name: "Restore journey recipe 불러오기" })
        .click();
      await expect(page.getByText("저장된 비교를 적용했습니다.")).toBeVisible();
      await expect(comparisonTable).toBeVisible();
      await expect(comparisonTable.getByRole("columnheader")).toHaveCount(3);
    } finally {
      await cleanupSubject(owner.userId);
    }
  });

  test("restores after re-login and reports stale operands truthfully", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const owner = await createVerifiedUser(page, "restore-relogin");
    try {
      await signIn(page, owner.email, owner.credential);
      const token = await serviceToken(page);
      await createSavedComparison(page, token, {
        title: "Restore journey recipe",
        itemIds: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
      });
      await createSavedComparison(page, token, {
        title: "Restore stale recipe",
        itemIds: [
          "Item_Weapon_HK416_C",
          "Item_Weapon_AWM_C",
          "Item_Weapon_Ghost_C",
        ],
      });

      await signIn(page, owner.email, owner.credential);
      await page.goto("/players/steam/WiskyNINJA/statistics", {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByRole("table", { name: "무기 비교" })
      ).toHaveCount(0);
      await page
        .getByRole("button", { name: "Restore journey recipe 불러오기" })
        .click();
      await expect(page.getByText("저장된 비교를 적용했습니다.")).toBeVisible();
      const comparisonTable = page.getByRole("table", { name: "무기 비교" });
      await expect(comparisonTable).toBeVisible();
      await expect(comparisonTable.getByRole("columnheader")).toHaveCount(3);

      await page
        .getByRole("button", { name: "Restore stale recipe 불러오기" })
        .click();
      await expect(
        page.getByText(
          "일부 항목(1개)이 현재 데이터에 없어 나머지 항목만 적용했습니다."
        )
      ).toBeVisible();
      await expect(comparisonTable).toBeVisible();
      await expect(comparisonTable.getByRole("columnheader")).toHaveCount(3);
      await expect(page.getByText("Item_Weapon_Ghost_C")).toHaveCount(0);
    } finally {
      await cleanupSubject(owner.userId);
    }
  });
});
