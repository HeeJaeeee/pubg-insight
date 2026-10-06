import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

const APP_ORIGIN = "http://127.0.0.1:3410";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required for the P27 session lifecycle browser fixture");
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
): Promise<{ userId: string; email: string; credential: string }> {
  const runId = `session-${Date.now().toString(36)}-${process.pid}`;
  const email = `${runId}@local.pubg-insight.test`;
  const credential = [runId, runId, "P27", "session"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: "P27 Session Lifecycle",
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

  const signin = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password: credential },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signin.status()).toBe(200);

  return { userId: userId!, email, credential };
}

async function createOtherSession(
  email: string,
  credential: string,
  userAgent: string,
): Promise<APIRequestContext> {
  const context = await playwrightRequest.newContext({
    baseURL: APP_ORIGIN,
    extraHTTPHeaders: {
      Origin: APP_ORIGIN,
      "User-Agent": userAgent,
    },
  });
  const response = await context.post("/api/auth/sign-in/email", {
    data: { email, password: credential },
  });
  expect(response.status()).toBe(200);
  return context;
}

async function sessionJson(context: APIRequestContext): Promise<unknown> {
  const response = await context.get("/api/auth/get-session");
  expect(response.status()).toBe(200);
  return response.json();
}

async function deleteUser(userId: string): Promise<void> {
  await db.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
}

test.describe.serial("P27 multi-session lifecycle and explicit logout", () => {
  test.beforeAll(async () => {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
  });

  test.afterAll(async () => {
    await db.end();
  });

  test("revoke-one, revoke-all-other, and current logout preserve the correct session boundary", async ({
    page,
  }) => {
    const user = await createVerifiedCredentialSession(page);
    const otherA = await createOtherSession(
      user.email,
      user.credential,
      "P27 Other Session A",
    );
    const otherB = await createOtherSession(
      user.email,
      user.credential,
      "P27 Other Session B",
    );

    try {
      await page.goto("/account");
      await expect(page.getByRole("heading", { name: "로그인된 세션" })).toBeVisible();
      await expect(page.getByText("현재 세션")).toBeVisible();
      await expect(page.getByText("P27 Other Session A", { exact: true })).toBeVisible();
      await expect(page.getByText("P27 Other Session B", { exact: true })).toBeVisible();

      expect(await sessionJson(otherA)).not.toBeNull();
      expect(await sessionJson(otherB)).not.toBeNull();
      expect(await page.request.get("/api/auth/get-session").then((r) => r.json())).not.toBeNull();

      await page.getByRole("button", {
        name: "세션 해제 (P27 Other Session A)",
      }).click();

      await expect(page.getByText("P27 Other Session A", { exact: true })).toBeHidden();
      expect(await sessionJson(otherA)).toBeNull();
      expect(await sessionJson(otherB)).not.toBeNull();
      expect(await page.request.get("/api/auth/get-session").then((r) => r.json())).not.toBeNull();

      await page.getByRole("button", { name: "다른 세션 모두 로그아웃" }).click();

      await expect(page.getByText("P27 Other Session B", { exact: true })).toBeHidden();
      expect(await sessionJson(otherB)).toBeNull();
      expect(await page.request.get("/api/auth/get-session").then((r) => r.json())).not.toBeNull();
      await expect(page.getByRole("button", { name: "로그아웃", exact: true })).toBeVisible();

      await page.getByRole("button", { name: "로그아웃", exact: true }).click();
      await page.waitForURL("**/login");

      expect(await page.request.get("/api/auth/get-session").then((r) => r.json())).toBeNull();

      await page.goto("/account");
      await page.waitForURL("**/login");
    } finally {
      await otherA.dispose();
      await otherB.dispose();
      await deleteUser(user.userId);
    }
  });
});
