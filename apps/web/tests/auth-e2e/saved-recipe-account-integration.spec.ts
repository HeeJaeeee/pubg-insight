import { expect, test, type Page } from "@playwright/test";

import { installP20Fixtures } from "../phase8-e2e/p20-browser-support";

const APP_ORIGIN = "http://127.0.0.1:3410";
const API_ORIGIN = "http://127.0.0.1:58027";
const CURRENT_ACCOUNT_ID = "account.p20-browser";
const CURRENT_PLAYER_NAME = "WiskyNINJA";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required for the P27 saved-recipe fixture");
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
  const credential = [runId, runId, "P27", "saved-recipe"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: `P27 ${prefix}`,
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
  payload: {
    title: string;
    accountId: string;
  },
): Promise<{ comparison_id: string; title: string; player_name?: string | null }> {
  const response = await page.request.post(`${API_ORIGIN}/api/v1/me/comparisons`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      title: payload.title,
      comparison_kind: "weapon",
      platform: "steam",
      account_id: payload.accountId,
      parent_weapon_item_id: null,
      item_ids: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
    },
  });
  expect(response.status()).toBe(200);
  return response.json();
}

async function cleanupSubject(userId: string): Promise<void> {
  await db.query("DELETE FROM app.saved_comparisons WHERE auth_subject = $1", [userId]);
  await db.query("DELETE FROM app.recent_player_searches WHERE auth_subject = $1", [userId]);
  await db.query("DELETE FROM app.player_favorites WHERE auth_subject = $1", [userId]);
  await db.query("DELETE FROM app.account_preferences WHERE auth_subject = $1", [userId]);
  await db.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
}

test.describe.serial("P27 saved-recipe Account/Statistics integration", () => {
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

  test("keeps recipes owner-scoped, exposes the Account library, and filters Statistics to the current player", async ({
    page,
  }) => {
    const owner = await createVerifiedUser(page, "recipe-owner");
    const otherOwner = await createVerifiedUser(page, "recipe-other-owner");
    const suffix = owner.userId.slice(0, 8);
    const otherAccountId = `account.p27.recipe.${suffix}`;
    const otherPlayerName = `RecipeOther${suffix}`;

    try {
      await db.query(
        "INSERT INTO app.players (platform, account_id, player_name, updated_at) VALUES ('steam', $1, $2, NOW())",
        [otherAccountId, otherPlayerName],
      );

      await signIn(page, owner.email, owner.credential);
      const ownerToken = await serviceToken(page);
      const currentRecipe = await createSavedComparison(page, ownerToken, {
        title: "Owner current recipe",
        accountId: CURRENT_ACCOUNT_ID,
      });
      const otherRecipe = await createSavedComparison(page, ownerToken, {
        title: "Owner other-player recipe",
        accountId: otherAccountId,
      });

      await signIn(page, otherOwner.email, otherOwner.credential);
      const otherToken = await serviceToken(page);
      const privateRecipe = await createSavedComparison(page, otherToken, {
        title: "Other owner secret recipe",
        accountId: CURRENT_ACCOUNT_ID,
      });

      const otherList = await page.request.get(
        `${API_ORIGIN}/api/v1/me/comparisons`,
        { headers: { Authorization: `Bearer ${otherToken}` } },
      );
      expect(otherList.status()).toBe(200);
      const otherBody = (await otherList.json()) as {
        items?: Array<{ comparison_id?: string }>;
      };
      expect(otherBody.items?.map((item) => item.comparison_id)).toEqual([
        privateRecipe.comparison_id,
      ]);

      const crossOwnerDelete = await page.request.delete(
        `${API_ORIGIN}/api/v1/me/comparisons/${currentRecipe.comparison_id}`,
        { headers: { Authorization: `Bearer ${otherToken}` } },
      );
      expect(crossOwnerDelete.status()).toBe(404);

      await signIn(page, owner.email, owner.credential);
      await page.goto("/account", { waitUntil: "domcontentloaded" });

      const currentLink = page.getByRole("link", {
        name: "Owner current recipe 상세 통계 보기",
      });
      const otherPlayerLink = page.getByRole("link", {
        name: "Owner other-player recipe 상세 통계 보기",
      });

      await expect(page.getByRole("heading", { name: "저장된 비교" })).toBeVisible();
      await expect(currentLink).toBeVisible();
      await expect(otherPlayerLink).toBeVisible();
      await expect(page.getByText("Other owner secret recipe")).toHaveCount(0);

      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(currentLink).toBeVisible();
      await expect(otherPlayerLink).toBeVisible();

      await expect(currentLink).toHaveAttribute(
        "href",
        "/players/steam/WiskyNINJA/statistics",
      );
      await currentLink.click();
      await page.waitForURL("**/players/steam/WiskyNINJA/statistics");

      expect(new URL(page.url()).search).toBe("");
      await expect(
        page.getByRole("textbox", { name: "Owner current recipe 새 이름" }),
      ).toHaveValue("Owner current recipe");
      await expect(
        page.getByRole("textbox", { name: "Owner other-player recipe 새 이름" }),
      ).toHaveCount(0);
      await expect(page.getByText("Other owner secret recipe")).toHaveCount(0);
      await expect(
        page.getByText("같은 종류의 비교 대상 2개 이상을 선택하면 저장할 수 있습니다."),
      ).toBeVisible();

      await page.goto("/account", { waitUntil: "domcontentloaded" });
      await page
        .getByRole("button", {
          name: "Owner other-player recipe 저장 비교 삭제",
        })
        .click();

      await expect(
        page.getByRole("link", {
          name: "Owner other-player recipe 상세 통계 보기",
        }),
      ).toHaveCount(0);
      await expect
        .poll(async () => {
          const result = await db.query<{ count: number }>(
            "SELECT COUNT(*)::int AS count FROM app.saved_comparisons WHERE comparison_id = $1 AND auth_subject = $2",
            [otherRecipe.comparison_id, owner.userId],
          );
          return result.rows[0]?.count;
        })
        .toBe(0);
    } finally {
      await cleanupSubject(owner.userId);
      await cleanupSubject(otherOwner.userId);
      await db.query(
        "DELETE FROM app.players WHERE platform = 'steam' AND account_id = $1",
        [otherAccountId],
      );
    }
  });
});
