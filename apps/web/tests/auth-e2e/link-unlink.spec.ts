import { expect, test, type Page } from "@playwright/test";

const APP_ORIGIN = "http://127.0.0.1:3410";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required for the P27 link/unlink browser fixture");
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

async function createVerifiedCredentialSession(
  page: Page,
  label: string,
): Promise<{ userId: string; email: string }> {
  const runId = `${label}-${Date.now().toString(36)}-${process.pid}`;
  const email = `${runId}@local.pubg-insight.test`;
  const credential = [runId, runId, "P27", "credential"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: `P27 ${label}`,
      email,
      password: credential,
      callbackURL: "/account", termsVersion: "2026-10-01", ageConfirmed: true,
    },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signup.status()).toBe(200);

  const signupBody = (await signup.json()) as {
    user?: { id?: string; email?: string };
  };
  const userId = signupBody.user?.id;
  expect(userId).toBeTruthy();

  await db.query(
    'UPDATE auth."user" SET "emailVerified" = TRUE, "updatedAt" = NOW() WHERE id = $1',
    [userId],
  );

  const signin = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password: credential },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signin.status()).toBe(200);

  return { userId: userId!, email };
}

async function insertSocialAccount(
  userId: string,
  providerId: "google" | "discord",
  suffix: string,
): Promise<string> {
  const id = `p27-${providerId}-${suffix}`;
  await db.query(
    'INSERT INTO auth.account (id, "accountId", "providerId", "userId", "updatedAt") VALUES ($1, $2, $3, $4, NOW())',
    [id, `fixture-${providerId}-${suffix}`, providerId, userId],
  );
  return id;
}

async function providerCount(userId: string, providerId: string): Promise<number> {
  const result = await db.query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM auth.account WHERE "userId" = $1 AND "providerId" = $2',
    [userId, providerId],
  );
  return Number(result.rows[0]?.count ?? "0");
}

async function deleteUser(userId: string): Promise<void> {
  await db.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
}

test.describe.serial("P27 explicit social link/unlink browser safety", () => {
  test.beforeAll(async () => {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
  });

  test.afterAll(async () => {
    await db.end();
  });

  test("authenticated explicit link start + allowed unlink persist across reload", async ({
    page,
  }) => {
    const user = await createVerifiedCredentialSession(page, "link-unlink");
    const suffix = `${Date.now().toString(36)}-${process.pid}`;

    try {
      await insertSocialAccount(user.userId, "google", suffix);

      await page.goto("/account");
      await expect(page.getByRole("heading", { name: "연동된 계정" })).toBeVisible();

      const googleUnlink = page.getByRole("button", { name: "Google 연동 해제" });
      await expect(googleUnlink).toBeEnabled();

      await page.route("https://discord.com/**", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<!doctype html><title>Discord explicit link fixture</title>",
        });
      });

      const authorizationRequest = page.waitForRequest((request) => {
        const url = new URL(request.url());
        return (
          url.hostname === "discord.com" &&
          url.searchParams.get("client_id") === "fixture-discord-client-id"
        );
      });
      await page.getByRole("button", { name: "Discord 연동" }).click();
      const request = await authorizationRequest;
      const authorizationUrl = new URL(request.url());

      expect(authorizationUrl.searchParams.get("client_id")).toBe(
        "fixture-discord-client-id",
      );
      expect(authorizationUrl.searchParams.get("redirect_uri")).toBe(
        `${APP_ORIGIN}/api/auth/callback/discord`,
      );
      expect(authorizationUrl.searchParams.get("state")).toBeTruthy();
      expect(await providerCount(user.userId, "discord")).toBe(0);

      // Local Fast never contacts the real provider. Insert only the isolated
      // fixture user's authorized provider-completion result.
      await insertSocialAccount(user.userId, "discord", suffix);
      await page.context().clearCookies({ name: "better-auth.state" });

      await page.goto("/account");
      await expect(
        page.getByRole("button", { name: "Discord 연동 해제" }),
      ).toBeEnabled();
      await expect(
        page.getByRole("button", { name: "Google 연동 해제" }),
      ).toBeEnabled();

      await page.getByRole("button", { name: "Google 연동 해제" }).click();
      await expect(
        page.getByRole("button", { name: "Google 연동", exact: true }),
      ).toBeVisible();

      expect(await providerCount(user.userId, "google")).toBe(0);
      expect(await providerCount(user.userId, "discord")).toBe(1);

      await page.reload();
      await expect(
        page.getByRole("button", { name: "Google 연동", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Discord 연동 해제" }),
      ).toBeEnabled();
    } finally {
      await deleteUser(user.userId);
    }
  });

  test("final social authentication method is blocked in UI and by Better Auth", async ({
    page,
  }) => {
    const user = await createVerifiedCredentialSession(page, "final-method");
    const suffix = `${Date.now().toString(36)}-${process.pid}`;

    try {
      const googleAccountId = await insertSocialAccount(
        user.userId,
        "google",
        suffix,
      );
      await db.query(
        'DELETE FROM auth.account WHERE "userId" = $1 AND "providerId" = $2',
        [user.userId, "credential"],
      );

      expect(await providerCount(user.userId, "credential")).toBe(0);
      expect(await providerCount(user.userId, "google")).toBe(1);

      await page.goto("/account");
      const googleUnlink = page.getByRole("button", { name: "Google 연동 해제" });
      await expect(googleUnlink).toBeDisabled();
      await expect(
        page.getByText("다른 로그인 방법을 먼저 연결해야 해제할 수 있습니다."),
      ).toBeVisible();

      const directServerAttempt = await page.request.post(
        "/api/auth/unlink-account",
        {
          data: { accountId: googleAccountId },
          headers: { Origin: APP_ORIGIN },
        },
      );
      expect(directServerAttempt.status()).toBe(400);
      expect(await providerCount(user.userId, "google")).toBe(1);

      await page.reload();
      await expect(
        page.getByRole("button", { name: "Google 연동 해제" }),
      ).toBeDisabled();
      await expect(
        page.getByText("다른 로그인 방법을 먼저 연결해야 해제할 수 있습니다."),
      ).toBeVisible();
    } finally {
      await deleteUser(user.userId);
    }
  });
});
