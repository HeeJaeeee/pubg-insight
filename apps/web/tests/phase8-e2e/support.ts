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

export function seedPhase8Fixture(): void {
  const backendDir = path.resolve(__dirname, "../../../../backend");
  execSync("uv run python -m tests.test_phase5_vertical_slice", {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL || DATABASE_URL },
    stdio: "pipe",
  });
}

export function cleanPhase8Fixture(): void {
  const backendDir = path.resolve(__dirname, "../../../../backend");
  execSync("uv run python -m tests.test_phase5_vertical_slice --clean", {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL || DATABASE_URL },
    stdio: "pipe",
  });
}

export async function installApiProxy(page: Page): Promise<void> {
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
      await route.fulfill({ response });
    } catch {
      // Expected cancellation when page closes
    }
  });
}

export async function registerAndVerifyUser(
  request: APIRequestContext,
  email: string,
  password: string
): Promise<void> {
  const signup = await request.post("/api/auth/sign-up/email", {
    data: { name: "Phase 8 Tester", email, password, callbackURL: "/", termsVersion: "2026-10-01", ageConfirmed: true },
  });
  expect(signup.status()).toBe(200);

  const deadline = Date.now() + 15_000;
  let verifyUrlStr = "";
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
        .filter((val): val is string => typeof val === "string")
        .join("\n");
      const match = haystack.match(
        /https?:\/\/[^\s<>"']+\/api\/auth\/verify-email\?token=[^\s<>"']+/
      );
      if (match) {
        verifyUrlStr = match[0].replaceAll("\\u0026", "&");
        break;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  if (!verifyUrlStr) throw new Error(`Timed out waiting for email verification for ${email}`);
  const verifyUrl = new URL(verifyUrlStr);
  const verify = await request.get(`${verifyUrl.pathname}${verifyUrl.search}`, {
    maxRedirects: 0,
  });
  expect([200, 302, 303, 307, 308]).toContain(verify.status());
}
