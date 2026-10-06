import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const APP_ORIGIN = "http://127.0.0.1:3410";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required for the P27 admin-management browser fixture");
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

async function createVerifiedUser(
  page: Page,
  prefix: string,
  role: "user" | "admin",
): Promise<{ userId: string; email: string; credential: string }> {
  const runId = `${prefix}-${Date.now().toString(36)}-${process.pid}`;
  const email = `${runId}@local.pubg-insight.test`;
  const credential = [runId, runId, "P27", "admin-management"].join("-");

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: role === "admin" ? "P27 Management Admin" : "P27 Management Target",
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
    [userId, role],
  );

  await page.context().clearCookies();
  const signin = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password: credential },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signin.status()).toBe(200);

  return { userId: userId!, email, credential };
}

async function signIn(
  page: Page,
  email: string,
  credential: string,
): Promise<void> {
  await page.context().clearCookies();
  const signin = await page.request.post("/api/auth/sign-in/email", {
    data: { email, password: credential },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signin.status()).toBe(200);
}

async function deleteUser(userId: string): Promise<void> {
  await db.query('DELETE FROM auth."user" WHERE id = $1', [userId]);
}

test.describe.serial("P27 restricted admin management", () => {
  test.beforeAll(async () => {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
  });

  test.afterAll(async () => {
    await db.end();
  });

  test("blocks normal/no-TOTP users, then permits TOTP admin listing and approved role change", async ({
    page,
  }) => {
    const target = await createVerifiedUser(page, "managed-user", "user");
    let admin:
      | { userId: string; email: string; credential: string }
      | undefined;

    try {
      await page.goto("/account");
      await expect(
        page.getByRole("heading", { name: "사용자 관리" }),
      ).toHaveCount(0);

      const normalApi = await page.request.get(
        "/api/auth/admin/list-users?limit=5",
      );
      expect(normalApi.status()).toBe(403);

      admin = await createVerifiedUser(page, "management-admin", "admin");

      const noTotpApi = await page.request.get(
        "/api/auth/admin/list-users?limit=5",
      );
      expect(noTotpApi.status()).toBe(403);
      await expect(noTotpApi.json()).resolves.toMatchObject({
        code: "ADMIN_TOTP_REQUIRED",
      });

      await page.goto("/account");
      await expect(
        page.getByRole("heading", { name: "관리자 설정" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "사용자 관리" }),
      ).toHaveCount(0);

      await page
        .getByLabel(/^2단계 인증 현재 비밀번호/)
        .fill(admin.credential);
      await page
        .getByRole("button", { name: "2단계 인증 활성화" })
        .click();

      const setupUri = await page.getByLabel("인증 앱 등록 주소").inputValue();
      const secret = new URL(setupUri).searchParams.get("secret");
      expect(secret).toBeTruthy();

      await page
        .getByLabel(/^설정 확인 코드/)
        .fill(currentTotp(secret!));
      await page
        .getByRole("button", { name: "2단계 인증 설정 확인" })
        .click();

      await expect(
        page.getByRole("heading", { name: "사용자 관리" }),
      ).toBeVisible();
      await expect(page.getByText(target.email, { exact: true })).toBeVisible();

      const permittedApi = await page.request.get(
        `/api/auth/admin/list-users?searchValue=${encodeURIComponent(target.email)}&searchField=email&searchOperator=contains&limit=5`,
      );
      expect(permittedApi.status()).toBe(200);
      const permittedBody = (await permittedApi.json()) as {
        users?: Array<{ id?: string; email?: string }>;
      };
      expect(
        permittedBody.users?.some(
          (candidate) =>
            candidate.id === target.userId && candidate.email === target.email,
        ),
      ).toBe(true);

      await page
        .getByRole("button", {
          name: `${target.email} 관리자로 지정`,
        })
        .click();

      await expect
        .poll(async () => {
          const roleRow = await db.query<{ role: string | null }>(
            'SELECT role FROM auth."user" WHERE id = $1',
            [target.userId],
          );
          return roleRow.rows[0]?.role;
        })
        .toBe("admin");

      await expect(
        page.getByRole("button", {
          name: `${target.email} 일반 사용자로 지정`,
        }),
      ).toBeVisible();

      await expect(
        page.getByRole("button", { name: /사칭|impersonat/i }),
      ).toHaveCount(0);

      const impersonate = await page.request.post(
        "/api/auth/admin/impersonate-user",
        {
          data: { userId: target.userId },
          headers: { Origin: APP_ORIGIN },
        },
      );
      expect(impersonate.status()).toBe(403);
      await expect(impersonate.json()).resolves.toMatchObject({
        error: "IMPERSONATION_PROHIBITED",
      });

      await signIn(page, target.email, target.credential);
      const promotedWithoutTotp = await page.request.get(
        "/api/auth/admin/list-users?limit=5",
      );
      expect(promotedWithoutTotp.status()).toBe(403);
      await expect(promotedWithoutTotp.json()).resolves.toMatchObject({
        code: "ADMIN_TOTP_REQUIRED",
      });
    } finally {
      await deleteUser(target.userId);
      if (admin) await deleteUser(admin.userId);
    }
  });
});
