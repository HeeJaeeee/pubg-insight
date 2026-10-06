import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const APP_ORIGIN = "http://127.0.0.1:3410";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required for the P27 admin TOTP browser fixture");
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

async function createAdminSession(
  page: Page,
): Promise<{ userId: string; email: string; credential: string }> {
  const runId = `admin-totp-${Date.now().toString(36)}-${process.pid}`;
  const email = `${runId}@local.pubg-insight.test`;
  const credential = [runId, runId, "P27", "admin"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: "P27 Admin TOTP",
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
    'UPDATE auth."user" SET "emailVerified" = TRUE, role = $2, "updatedAt" = NOW() WHERE id = $1',
    [userId, "admin"],
  );

  await page.context().clearCookies();

  const signin = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password: credential },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signin.status()).toBe(200);

  return { userId: userId!, email, credential };
}

async function deleteUser(userId: string): Promise<void> {
  await db.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
}

test.describe.serial("P27 mandatory admin TOTP enforcement", () => {
  test.beforeAll(async () => {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
  });

  test.afterAll(async () => {
    await db.end();
  });

  test("blocks admin management until TOTP is active, then permits approved management", async ({
    page,
  }) => {
    const user = await createAdminSession(page);

    try {
      const blocked = await page.request.get("/api/auth/admin/list-users?limit=1");
      expect(blocked.status()).toBe(403);
      await expect(blocked.json()).resolves.toMatchObject({
        code: "ADMIN_TOTP_REQUIRED",
      });

      await page.goto("/account");
      await expect(page.getByText("관리자 설정")).toBeVisible();
      await expect(page.getByRole("heading", { name: "2단계 인증 (TOTP)" })).toBeVisible();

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

      const permitted = await page.request.get("/api/auth/admin/list-users?limit=1");
      expect(permitted.status()).toBe(200);
      await expect(permitted.json()).resolves.toMatchObject({
        users: expect.any(Array),
      });

      const impersonate = await page.request.post("/api/auth/admin/impersonate-user", {
        data: { userId: user.userId },
        headers: { Origin: APP_ORIGIN },
      });
      expect(impersonate.status()).toBe(403);
      await expect(impersonate.json()).resolves.toMatchObject({
        error: "IMPERSONATION_PROHIBITED",
      });
    } finally {
      await deleteUser(user.userId);
    }
  });
});
