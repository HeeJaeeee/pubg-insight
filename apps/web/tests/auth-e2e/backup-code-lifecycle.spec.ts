import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const APP_ORIGIN = "http://127.0.0.1:3410";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required for the P27 backup-code browser fixture");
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
  const runId = `backup-${Date.now().toString(36)}-${process.pid}`;
  const email = `${runId}@local.pubg-insight.test`;
  const credential = [runId, runId, "P27", "backup"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: "P27 Backup Code Lifecycle",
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

async function passwordLogin(page: Page, email: string, credential: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(/^이메일/).fill(email);
  await page.getByLabel(/^비밀번호/).fill(credential);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "2단계 인증", exact: true }),
  ).toBeVisible();
}

async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await page.waitForURL("**/login");
}

async function useBackupCode(page: Page, code: string): Promise<void> {
  await page.getByRole("button", { name: "복구 코드 사용" }).click();
  await page.getByLabel(/^복구 코드/).fill(code);
  await page.getByRole("button", { name: "인증 확인" }).click();
}

async function deleteUser(userId: string): Promise<void> {
  await db.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
}

test.describe.serial("P27 backup-code lifecycle", () => {
  test.beforeAll(async () => {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
  });

  test.afterAll(async () => {
    await db.end();
  });

  test("consumes backup codes once and invalidates the previous set on rotation", async ({
    page,
  }) => {
    const user = await createVerifiedCredentialSession(page);

    try {
      await page.goto("/account");

      await page
        .getByLabel(/^2단계 인증 현재 비밀번호/)
        .fill(user.credential);
      await page.getByRole("button", { name: "2단계 인증 활성화" }).click();

      const setupUri = await page.getByLabel("인증 앱 등록 주소").inputValue();
      const secret = new URL(setupUri).searchParams.get("secret");
      expect(secret).toBeTruthy();

      await page.getByLabel(/^설정 확인 코드/).fill(currentTotp(secret!));
      await page.getByRole("button", { name: "2단계 인증 설정 확인" }).click();
      await expect(page.getByText("2단계 인증 활성화됨")).toBeVisible();

      const firstCode = (await page.getByLabel("복구 코드 1", { exact: true }).textContent())?.trim();
      const oldUnconsumedCode = (await page.getByLabel("복구 코드 2", { exact: true }).textContent())?.trim();
      expect(firstCode).toBeTruthy();
      expect(oldUnconsumedCode).toBeTruthy();

      await signOut(page);
      await passwordLogin(page, user.email, user.credential);
      await useBackupCode(page, firstCode!);
      await page.waitForURL("**/account");

      await signOut(page);
      await passwordLogin(page, user.email, user.credential);
      await useBackupCode(page, firstCode!);
      await expect(
        page.getByText("복구 코드가 올바르지 않거나 이미 사용되었습니다."),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "2단계 인증", exact: true }),
      ).toBeVisible();

      await page.getByRole("button", { name: "인증 앱 코드 사용" }).click();
      await page.getByLabel(/^인증 코드/).fill(currentTotp(secret!));
      await page.getByRole("button", { name: "인증 확인" }).click();
      await page.waitForURL("**/account");

      await page
        .getByLabel(/^2단계 인증 현재 비밀번호/)
        .fill(user.credential);
      await page.getByRole("button", { name: "복구 코드 다시 만들기" }).click();

      const newCode = (await page.getByLabel("복구 코드 1", { exact: true }).textContent())?.trim();
      expect(newCode).toBeTruthy();
      expect(newCode).not.toBe(firstCode);
      expect(newCode).not.toBe(oldUnconsumedCode);

      await signOut(page);
      await passwordLogin(page, user.email, user.credential);
      await useBackupCode(page, oldUnconsumedCode!);
      await expect(
        page.getByText("복구 코드가 올바르지 않거나 이미 사용되었습니다."),
      ).toBeVisible();

      await page.getByLabel(/^복구 코드/).fill(newCode!);
      await page.getByRole("button", { name: "인증 확인" }).click();
      await page.waitForURL("**/account");
      await expect(page.getByRole("heading", { name: "로그인된 세션" })).toBeVisible();
    } finally {
      await deleteUser(user.userId);
    }
  });
});
