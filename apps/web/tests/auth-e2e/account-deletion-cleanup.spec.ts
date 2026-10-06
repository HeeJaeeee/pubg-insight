import { expect, test, type Page } from "@playwright/test";

import { deleteAppOwnedAccountData } from "../../src/auth/account-lifecycle";

const APP_ORIGIN = "http://127.0.0.1:3410";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required for the P27 account-deletion browser fixture");
}

interface DbClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
}

interface CleanupPoolClient {
  query(text: string, values?: unknown[]): Promise<unknown>;
  release(): void;
}

interface CleanupPool {
  connect(): Promise<CleanupPoolClient>;
  end(): Promise<void>;
}

type DbClientConstructor = new (config: { connectionString: string }) => DbClient;
type CleanupPoolConstructor = new (config: { connectionString: string }) => CleanupPool;
const { Client, Pool } = require("pg") as {
  Client: DbClientConstructor;
  Pool: CleanupPoolConstructor;
};

let db: DbClient;
let cleanupPool: CleanupPool;

async function createVerifiedCredentialSession(
  page: Page,
  prefix: string,
): Promise<{ userId: string; email: string; credential: string }> {
  const runId = `${prefix}-${Date.now().toString(36)}-${process.pid}`;
  const email = `${runId}@local.pubg-insight.test`;
  const credential = [runId, runId, "P27", "delete"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: "P27 Account Deletion",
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
  const signin = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password: credential },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signin.status()).toBe(200);

  return { userId: userId!, email, credential };
}

async function seedOwnedData(userId: string, suffix: string) {
  const platform = "steam";
  const accountId = `account.p27.delete.${suffix}`;
  const comparisonId = `p27-delete-${suffix}`;

  await db.query(
    `INSERT INTO app.players (platform, account_id, player_name, updated_at)
     VALUES ($1, $2, $3, NOW())`,
    [platform, accountId, `P27Delete${suffix}`],
  );
  await db.query(
    `INSERT INTO app.account_preferences
      (auth_subject, theme_mode, default_platform, default_account_id, created_at, updated_at)
     VALUES ($1, 'dark', $2, $3, NOW(), NOW())`,
    [userId, platform, accountId],
  );
  await db.query(
    `INSERT INTO app.player_favorites
      (auth_subject, platform, account_id, created_at)
     VALUES ($1, $2, $3, NOW())`,
    [userId, platform, accountId],
  );
  await db.query(
    `INSERT INTO app.recent_player_searches
      (auth_subject, platform, account_id, last_searched_at, search_count)
     VALUES ($1, $2, $3, NOW(), 2)`,
    [userId, platform, accountId],
  );
  await db.query(
    `INSERT INTO app.saved_comparisons
      (comparison_id, auth_subject, title, comparison_kind, platform, account_id,
       parent_weapon_item_id, created_at, updated_at)
     VALUES ($1, $2, 'P27 deletion cleanup', 'weapon', $3, $4, NULL, NOW(), NOW())`,
    [comparisonId, userId, platform, accountId],
  );
  await db.query(
    `INSERT INTO app.saved_comparison_items (comparison_id, position, item_id)
     VALUES ($1, 0, 'Item_Weapon_AK47_C')`,
    [comparisonId],
  );

  return { platform, accountId, comparisonId };
}

async function ownedCounts(userId: string, comparisonId: string) {
  const result = await db.query<{
    preferences: number;
    favorites: number;
    history: number;
    comparisons: number;
    comparison_items: number;
  }>(
    `SELECT
      (SELECT COUNT(*)::int FROM app.account_preferences WHERE auth_subject = $1) AS preferences,
      (SELECT COUNT(*)::int FROM app.player_favorites WHERE auth_subject = $1) AS favorites,
      (SELECT COUNT(*)::int FROM app.recent_player_searches WHERE auth_subject = $1) AS history,
      (SELECT COUNT(*)::int FROM app.saved_comparisons WHERE auth_subject = $1) AS comparisons,
      (SELECT COUNT(*)::int FROM app.saved_comparison_items WHERE comparison_id = $2) AS comparison_items`,
    [userId, comparisonId],
  );
  return result.rows[0]!;
}

async function deleteFixtureIdentity(userId: string): Promise<void> {
  await db.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
}

async function deleteFixturePlayer(platform: string, accountId: string): Promise<void> {
  await db.query(
    "DELETE FROM app.players WHERE platform = $1 AND account_id = $2",
    [platform, accountId],
  );
}

test.describe.serial("P27 transactional account deletion cleanup", () => {
  test.beforeAll(async () => {
    db = new Client({ connectionString: DATABASE_URL });
    cleanupPool = new Pool({ connectionString: DATABASE_URL });
    await db.connect();
  });

  test.afterAll(async () => {
    await db.end();
    await cleanupPool.end();
  });

  test("credential deletion removes Better Auth identity and all app-owned persistence", async ({
    page,
  }) => {
    const user = await createVerifiedCredentialSession(page, "credential-delete");
    const fixture = await seedOwnedData(user.userId, user.userId.slice(0, 8));

    try {
      expect(await ownedCounts(user.userId, fixture.comparisonId)).toEqual({
        preferences: 1,
        favorites: 1,
        history: 1,
        comparisons: 1,
        comparison_items: 1,
      });

      await page.goto("/account");
      await expect(page.getByRole("heading", { name: "계정 삭제" })).toBeVisible();

      await page.getByLabel(/^비밀번호 확인/).fill("definitely-wrong-password");
      await page.getByRole("button", { name: "계정 영구 삭제" }).click();
      await expect(
        page.getByText("현재 비밀번호를 확인하고 다시 시도해 주세요."),
      ).toBeVisible();

      expect(await ownedCounts(user.userId, fixture.comparisonId)).toEqual({
        preferences: 1,
        favorites: 1,
        history: 1,
        comparisons: 1,
        comparison_items: 1,
      });

      await page.getByLabel(/^비밀번호 확인/).fill(user.credential);
      await page.getByRole("button", { name: "계정 영구 삭제" }).click();
      await page.waitForURL(APP_ORIGIN + "/");

      const identity = await db.query<{ count: number }>(
        'SELECT COUNT(*)::int AS count FROM auth."user" WHERE id = $1',
        [user.userId],
      );
      expect(identity.rows[0]?.count).toBe(0);

      expect(await ownedCounts(user.userId, fixture.comparisonId)).toEqual({
        preferences: 0,
        favorites: 0,
        history: 0,
        comparisons: 0,
        comparison_items: 0,
      });

      const relogin = await page.request.post("/api/auth/sign-in/email", {
        data: { email: user.email, password: user.credential },
        headers: { Origin: APP_ORIGIN },
      });
      expect(relogin.status()).not.toBe(200);

      await expect(
        deleteAppOwnedAccountData(user.userId, cleanupPool as never),
      ).resolves.toBeUndefined();
      await expect(
        deleteAppOwnedAccountData(user.userId, cleanupPool as never),
      ).resolves.toBeUndefined();
    } finally {
      await deleteFixtureIdentity(user.userId);
      await deleteAppOwnedAccountData(user.userId, cleanupPool as never);
      await deleteFixturePlayer(fixture.platform, fixture.accountId);
    }
  });

  test("OAuth-only deletion uses fresh-session confirmation without inventing a password", async ({
    page,
  }) => {
    const user = await createVerifiedCredentialSession(page, "oauth-delete");
    const oauthAccountId = `oauth-${user.userId}`;

    try {
      await db.query(
        `INSERT INTO auth.account
          (id, "accountId", "providerId", "userId", "createdAt", "updatedAt")
         VALUES ($1, $2, 'google', $3, NOW(), NOW())`,
        [oauthAccountId, `google-${user.userId}`, user.userId],
      );
      await db.query(
        `DELETE FROM auth.account
         WHERE "userId" = $1 AND "providerId" = 'credential'`,
        [user.userId],
      );

      await page.goto("/account");
      await expect(
        page.getByText(/소셜 로그인 전용 계정은 현재 로그인 세션을 확인한 뒤 삭제합니다/),
      ).toBeVisible();

      expect(page.getByLabel(/^비밀번호 확인/)).toHaveCount(0);
      const confirmation = page.getByLabel(/^삭제 확인/);
      const deleteAction = page.getByRole("button", { name: "계정 영구 삭제" });
      await expect(deleteAction).toBeDisabled();

      await confirmation.fill("삭제");
      await expect(deleteAction).toBeEnabled();
      await deleteAction.click();
      await page.waitForURL(APP_ORIGIN + "/");

      const identity = await db.query<{ count: number }>(
        'SELECT COUNT(*)::int AS count FROM auth."user" WHERE id = $1',
        [user.userId],
      );
      expect(identity.rows[0]?.count).toBe(0);
    } finally {
      await deleteFixtureIdentity(user.userId);
      await deleteAppOwnedAccountData(user.userId, cleanupPool as never);
    }
  });
});
