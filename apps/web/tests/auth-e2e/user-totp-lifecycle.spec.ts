import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const APP_ORIGIN = "http://127.0.0.1:3410";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required for the P27 TOTP browser fixture");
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

function decodeBase32(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const normalized = input.toUpperCase().replace(/=+$/g, "");
  let bits = "";

  for (const character of normalized) {
    const value = alphabet.indexOf(character);
    if (value < 0) throw new Error("Invalid base32 TOTP secret");
    bits += value.toString(2).padStart(5, "0");
  }

  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
  }
  return Buffer.from(bytes);
}

function currentTotp(secret: string, now = Date.now()): string {
  const counter = Math.floor(now / 1000 / 30);
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));

  const digest = createHmac("sha1", decodeBase32(secret))
    .update(counterBuffer)
    .digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);

  return String(binary % 1_000_000).padStart(6, "0");
}

async function createVerifiedCredentialSession(
  page: Page,
): Promise<{ userId: string; email: string; credential: string }> {
  const runId = `totp-${Date.now().toString(36)}-${process.pid}`;
  const email = `${runId}@local.pubg-insight.test`;
  const credential = [runId, runId, "P27", "totp"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: "P27 TOTP Lifecycle",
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

async function readTwoFactorState(userId: string): Promise<{
  enabled: boolean;
  rows: number;
  verified: boolean | null;
}> {
  const user = await db.query<{ enabled: boolean }>(
    'SELECT COALESCE("twoFactorEnabled", FALSE) AS enabled FROM auth."user" WHERE id = $1',
    [userId],
  );
  const factor = await db.query<{ verified: boolean | null }>(
    'SELECT verified FROM auth."twoFactor" WHERE "userId" = $1',
    [userId],
  );

  return {
    enabled: Boolean(user.rows[0]?.enabled),
    rows: factor.rowCount ?? factor.rows.length,
    verified: factor.rows[0]?.verified ?? null,
  };
}

async function deleteUser(userId: string): Promise<void> {
  await db.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
}

test.describe.serial("P27 normal-user TOTP lifecycle", () => {
  test.beforeAll(async () => {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
  });

  test.afterAll(async () => {
    await db.end();
  });

  test("enrolls, verifies, requires TOTP at next login, and disables on the server", async ({
    page,
  }) => {
    const user = await createVerifiedCredentialSession(page);

    try {
      await page.goto("/account");
      await expect(page.getByRole("heading", { name: "2단계 인증 (TOTP)" })).toBeVisible();

      await page
        .getByLabel(/^2단계 인증 현재 비밀번호/)
        .fill(user.credential);
      await page.getByRole("button", { name: "2단계 인증 활성화" }).click();

      const setupUriInput = page.getByLabel("인증 앱 등록 주소");
      await expect(setupUriInput).toBeVisible();
      const setupUri = await setupUriInput.inputValue();
      expect(setupUri).toContain("otpauth://totp/");
      expect(setupUri).toContain("PUBG%20Insight");

      const setupUrl = new URL(setupUri);
      const secret = setupUrl.searchParams.get("secret");
      expect(secret).toBeTruthy();

      const pendingState = await readTwoFactorState(user.userId);
      expect(pendingState.enabled).toBe(false);
      expect(pendingState.rows).toBe(1);
      expect(pendingState.verified).toBe(false);

      await page.getByLabel(/^설정 확인 코드/).fill(currentTotp(secret!));
      await page.getByRole("button", { name: "2단계 인증 설정 확인" }).click();

      await expect(page.getByText("2단계 인증 활성화됨")).toBeVisible();

      const enabledState = await readTwoFactorState(user.userId);
      expect(enabledState.enabled).toBe(true);
      expect(enabledState.rows).toBe(1);
      expect(enabledState.verified).toBe(true);

      await page.getByRole("button", { name: "로그아웃", exact: true }).click();
      await page.waitForURL("**/login");

      await page.getByLabel(/^이메일/).fill(user.email);
      await page.getByLabel(/^비밀번호/).fill(user.credential);
      await page.getByRole("button", { name: "로그인", exact: true }).click();

      await expect(page.getByRole("heading", { name: "2단계 인증" })).toBeVisible();
      await page.getByLabel(/^인증 코드/).fill(currentTotp(secret!));
      await page.getByRole("button", { name: "인증 확인" }).click();

      await page.waitForURL("**/account");
      await expect(page.getByText("2단계 인증 활성화됨")).toBeVisible();

      await page
        .getByLabel(/^2단계 인증 현재 비밀번호/)
        .fill(user.credential);
      await page.getByRole("button", { name: "2단계 인증 비활성화" }).click();

      await expect(
        page.getByText("2단계 인증이 설정되지 않았습니다."),
      ).toBeVisible();

      const disabledState = await readTwoFactorState(user.userId);
      expect(disabledState.enabled).toBe(false);
      expect(disabledState.rows).toBe(0);

      await page.getByRole("button", { name: "로그아웃", exact: true }).click();
      await page.waitForURL("**/login");

      await page.getByLabel(/^이메일/).fill(user.email);
      await page.getByLabel(/^비밀번호/).fill(user.credential);
      await page.getByRole("button", { name: "로그인", exact: true }).click();

      await page.waitForURL("**/account");
      await expect(page.getByRole("heading", { name: "로그인된 세션" })).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "2단계 인증", exact: true }),
      ).toHaveCount(0);
    } finally {
      await deleteUser(user.userId);
    }
  });
});
