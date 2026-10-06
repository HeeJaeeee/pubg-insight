import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { execSync } from "node:child_process";
import path from "node:path";

const API_ORIGIN = "http://127.0.0.1:58000";
const MAILPIT_ORIGIN = process.env.MAILPIT_ORIGIN || "http://127.0.0.1:58025";
const DATABASE_URL =
  "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight";

type MailpitAddress = { Address?: string };
type MailpitListMessage = { ID?: string; Subject?: string; To?: MailpitAddress[] };
type MailpitList = { messages?: MailpitListMessage[] };

type WeaponAnalytics = {
  provenance: {
    sample_size: number;
    valid_match_count: number;
    partial_match_count: number;
    window_start: string | null;
    window_end: string | null;
    updated_at: string;
    parser_version: string;
    metric_definition_version: string;
  };
  weapon_item_id: string;
  valid_match_count: number;
  usage_match_count: number;
  usage_rate: number | null;
  kills: number;
  damage: number;
  average_placement_when_used: number | null;
  top10_rate_when_used: number | null;
};

type WeaponCollection = {
  platform: string;
  player_name: string;
  state: string;
  provenance: WeaponAnalytics["provenance"];
  weapons?: WeaponAnalytics[];
};

type AttachmentAnalytics = {
  weapon_item_id: string;
  attachment_item_id: string;
  attachment_usage_match_count: number;
  weapon_usage_match_count: number;
  attachment_usage_rate: number | null;
  kills?: number;
  damage?: number;
  average_placement_when_used: number | null;
  top10_rate_when_used: number | null;
  provenance: WeaponAnalytics["provenance"];
};

type AttachmentCollection = {
  platform: string;
  player_name: string;
  weapon_item_id: string;
  state: string;
  provenance: WeaponAnalytics["provenance"];
  attachments?: AttachmentAnalytics[];
};

export function seedPhase7Fixture(): void {
  const backendDir = path.resolve(__dirname, "../../../../backend");
  execSync("uv run python -m tests.test_phase5_vertical_slice", {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL || DATABASE_URL },
    stdio: "pipe",
  });
  execSync(
    'uv run python -c "import os, redis; r=redis.from_url(os.getenv(\'REDIS_URL\', \'redis://:change-me-local-only@127.0.0.1:56379/0\')); [r.delete(k) for k in r.scan_iter(\'abuse:*\')]"',
    {
      cwd: backendDir,
      env: { ...process.env },
      stdio: "pipe",
    }
  );
}

export function cleanPhase7Fixture(): void {
  const backendDir = path.resolve(__dirname, "../../../../backend");
  execSync("uv run python -m tests.test_phase5_vertical_slice --clean", {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL || DATABASE_URL },
    stdio: "pipe",
  });
  execSync(
    'uv run python -c "import os, redis; r=redis.from_url(os.getenv(\'REDIS_URL\', \'redis://:change-me-local-only@127.0.0.1:56379/0\')); [r.delete(k) for k in r.scan_iter(\'abuse:*\')]"',
    {
      cwd: backendDir,
      env: { ...process.env },
      stdio: "pipe",
    }
  );
}

function expandedWeaponCollection(payload: WeaponCollection): WeaponCollection {
  const existing = payload.weapons ?? [];
  if (existing.length === 0 || existing.length >= 5) return payload;
  const source = existing[0]!;
  const additions = ["Phase7Alpha", "Phase7Bravo", "Phase7Charlie"]
    .slice(0, 5 - existing.length)
    .map((suffix, index) => ({
      ...source,
      weapon_item_id: `Item_Weapon_${suffix}_C`,
      usage_match_count: Math.max(0, source.usage_match_count - (index + 1)),
      kills: Math.max(0, source.kills - (index + 1)),
      damage: Math.max(0, source.damage - (index + 1) * 10),
    }));
  return { ...payload, weapons: [...existing, ...additions] };
}

function expandedAttachmentCollection(
  payload: AttachmentCollection
): AttachmentCollection {
  const existing = payload.attachments ?? [];
  if (existing.length === 0 || existing.length >= 4) return payload;
  const source = existing[0]!;
  const additions = ["Phase7Grip", "Phase7Mag", "Phase7Muzzle"]
    .slice(0, 4 - existing.length)
    .map((suffix, index) => ({
      ...source,
      attachment_item_id: `Item_Attach_Weapon_Phase7_${suffix}_C`,
      attachment_usage_match_count: Math.max(
        0,
        source.attachment_usage_match_count - (index + 1)
      ),
    }));
  return { ...payload, attachments: [...existing, ...additions] };
}

export async function installApiProxy(
  page: Page,
  options: {
    expandWeapons?: boolean;
    expandAttachments?: boolean;
    tamperSecondWeaponMetricVersion?: string;
  } = {}
): Promise<void> {
  await page.route("**/api/v1/**", async (route) => {
    if (page.isClosed()) return;
    const req = route.request();
    const url = new URL(req.url());
    const targetUrl = `${API_ORIGIN}${url.pathname}${url.search}`;
    try {
      const response = await route.fetch({
        url: targetUrl,
        method: req.method(),
        headers: req.headers(),
        postData: req.postData() ?? undefined,
      });
      if (page.isClosed()) return;

      if (
        (options.expandWeapons ||
          options.tamperSecondWeaponMetricVersion !== undefined) &&
        req.method() === "GET" &&
        /\/api\/v1\/players\/[^/]+\/[^/]+\/weapons$/.test(url.pathname) &&
        response.ok()
      ) {
        const payload = (await response.json()) as WeaponCollection;
        const expanded = options.expandWeapons
          ? expandedWeaponCollection(payload)
          : payload;
        const tampered = options.tamperSecondWeaponMetricVersion;
        const weapons = tampered
          ? (expanded.weapons ?? []).map((weapon, index) =>
              index === 1
                ? {
                    ...weapon,
                    provenance: {
                      ...weapon.provenance,
                      metric_definition_version: tampered,
                    },
                  }
                : weapon
            )
          : expanded.weapons;
        await route.fulfill({
          status: response.status(),
          contentType: "application/json",
          body: JSON.stringify({ ...expanded, weapons }),
        });
        return;
      }

      if (
        options.expandAttachments &&
        req.method() === "GET" &&
        /\/api\/v1\/players\/[^/]+\/[^/]+\/weapons\/.+\/attachments$/.test(
          url.pathname
        ) &&
        response.ok()
      ) {
        const payload = (await response.json()) as AttachmentCollection;
        await route.fulfill({
          status: response.status(),
          contentType: "application/json",
          body: JSON.stringify(expandedAttachmentCollection(payload)),
        });
        return;
      }

      await route.fulfill({ response });
    } catch {
      // Expected cancellation is possible when a test closes a page/context.
    }
  });
}

async function waitForVerificationUrl(email: string): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const list = (await (await fetch(`${MAILPIT_ORIGIN}/api/v1/messages`)).json()) as MailpitList;
    const message = list.messages?.find(
      (candidate) =>
        candidate.Subject === "[PUBG Insight] 이메일 인증 안내" &&
        candidate.To?.some((to) => to.Address?.toLowerCase() === email.toLowerCase())
    );
    if (message?.ID) {
      const detail = (await (
        await fetch(`${MAILPIT_ORIGIN}/api/v1/message/${message.ID}`)
      ).json()) as Record<string, unknown>;
      const haystack = [
        detail.Text,
        detail.HTML,
        detail.TextBody,
        detail.HTMLBody,
        JSON.stringify(detail),
      ]
        .filter((value): value is string => typeof value === "string")
        .join("\n");
      const match = haystack.match(
        /https?:\/\/[^\s<>"']+\/api\/auth\/verify-email\?token=[^\s<>"']+/
      );
      if (match) return match[0].replaceAll("\\u0026", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for verification mail for ${email}`);
}

export async function registerAndVerifyUser(
  request: APIRequestContext,
  email: string,
  password: string
): Promise<void> {
  const signup = await request.post("/api/auth/sign-up/email", {
    data: { name: "Phase 7 Tester", email, password, callbackURL: "/", termsVersion: "2026-10-01", ageConfirmed: true },
  });
  expect(signup.status()).toBe(200);

  const verifyUrl = new URL(await waitForVerificationUrl(email));
  const verify = await request.get(`${verifyUrl.pathname}${verifyUrl.search}`, {
    maxRedirects: 0,
  });
  expect([200, 302, 303, 307, 308]).toContain(verify.status());
}

export async function loginViaUI(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.locator("#signin-email").fill(email);
  await page.locator("#signin-password").fill(password);
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL("/account");
}

export async function deleteAppAccountData(page: Page): Promise<void> {
  const result = await page.evaluate(async () => {
    const tokenResponse = await fetch("/api/auth/token", { credentials: "include" });
    if (!tokenResponse.ok) return { ok: false, stage: "token", status: tokenResponse.status };
    const payload = (await tokenResponse.json()) as { token?: string };
    if (!payload.token) return { ok: false, stage: "token-body", status: 0 };
    const cleanup = await fetch("/api/v1/me/account-data", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${payload.token}` },
    });
    return { ok: cleanup.ok, stage: "cleanup", status: cleanup.status };
  });
  expect(result).toEqual({ ok: true, stage: "cleanup", status: 200 });
}
