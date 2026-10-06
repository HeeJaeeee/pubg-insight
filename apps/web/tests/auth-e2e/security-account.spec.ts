import { expect, test } from "@playwright/test";

const APP_ORIGIN = "http://127.0.0.1:3410";
const MAILPIT_API = `${process.env.MAILPIT_ORIGIN || "http://127.0.0.1:58025"}/api/v1`;

interface MailpitMessage {
  ID: string;
  Snippet: string;
  Subject: string;
  To: { Address: string; Name: string }[];
}

async function findVerificationLink(email: string): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const response = await fetch(`${MAILPIT_API}/messages`);
    if (!response.ok) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      continue;
    }
    const payload = (await response.json()) as { messages?: MailpitMessage[] };
    const matching = (payload.messages ?? []).filter((msg) =>
      msg.To.some((recipient) => recipient.Address.toLowerCase() === email.toLowerCase()),
    );
    for (const msg of matching) {
      const detailResponse = await fetch(`${MAILPIT_API}/message/${msg.ID}`);
      if (!detailResponse.ok) continue;
      const detail = (await detailResponse.json()) as { HTML?: string; Text?: string };
      const haystack = [detail.Text, detail.HTML, msg.Snippet]
        .filter((value): value is string => typeof value === "string")
        .join("\n");
      const match = haystack.match(/https?:\/\/[^\s<>"']+\/api\/auth\/verify-email\?token=[^\s<>"']+/);
      if (match) return match[0].replaceAll("\\u0026", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for Mailpit verification message for ${email}`);
}

test.describe("Security, 2FA, and account deletion lifecycle E2E", () => {
  test("prohibits impersonation endpoints with HTTP 403", async ({ request }) => {
    // Defense-in-depth: impersonation endpoints must be rejected
    const impersonatePost = await request.post("/api/auth/admin/impersonate-user", {
      data: { userId: "victim-123" },
      headers: { Origin: APP_ORIGIN },
    });
    expect(impersonatePost.status()).toBe(403);

    const impersonateGet = await request.get("/api/auth/impersonate-user", {
      headers: { Origin: APP_ORIGIN },
    });
    expect(impersonateGet.status()).toBe(403);
  });

  test("proves TOTP generation endpoint is available for authenticated user", async ({ request }) => {
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `phase3-2fa-${runId}@local.pubg-insight.test`;
    const password = `PUBG Insight passphrase ${runId} with spaces`;

    // 1. Signup
    const signupRes = await request.post("/api/auth/sign-up/email", {
      data: { name: "2FA E2E User", email, password, callbackURL: "/", termsVersion: "2026-10-01", ageConfirmed: true },
      headers: { Origin: APP_ORIGIN },
    });
    expect(signupRes.status()).toBe(200);

    // 2. Verify Email via Mailpit
    const verifyUrlObj = new URL(await findVerificationLink(email));
    const verifyRes = await request.get(
      `${verifyUrlObj.pathname}${verifyUrlObj.search}`,
      { maxRedirects: 0 },
    );
    expect([200, 302, 303, 307, 308]).toContain(verifyRes.status());

    // 3. Sign in to obtain session cookie
    const signinRes = await request.post("/api/auth/sign-in/email", {
      data: { email, password },
      headers: { Origin: APP_ORIGIN },
    });
    expect(signinRes.status()).toBe(200);

    // 4. Enable TOTP
    const enableRes = await request.post("/api/auth/two-factor/enable", {
      data: { password },
      headers: { Origin: APP_ORIGIN },
    });
    expect(enableRes.status()).toBe(200);
    const enableData = await enableRes.json();
    expect(enableData.totpURI).toContain("PUBG%20Insight");
  });

  test("deletes user account and invalidates session", async ({ request }) => {
    const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `phase3-del-${runId}@local.pubg-insight.test`;
    const password = `PUBG Insight passphrase ${runId} with spaces`;

    // 1. Signup
    const signupRes = await request.post("/api/auth/sign-up/email", {
      data: { name: "Delete User E2E", email, password, callbackURL: "/", termsVersion: "2026-10-01", ageConfirmed: true },
      headers: { Origin: APP_ORIGIN },
    });
    expect(signupRes.status()).toBe(200);

    // 2. Verify Email via Mailpit
    const verifyUrlObj = new URL(await findVerificationLink(email));
    const verifyRes = await request.get(
      `${verifyUrlObj.pathname}${verifyUrlObj.search}`,
      { maxRedirects: 0 },
    );
    expect([200, 302, 303, 307, 308]).toContain(verifyRes.status());

    // 3. Sign in
    const signinRes = await request.post("/api/auth/sign-in/email", {
      data: { email, password },
      headers: { Origin: APP_ORIGIN },
    });
    expect(signinRes.status()).toBe(200);

    // 4. Delete user account
    const deleteRes = await request.post("/api/auth/delete-user", {
      data: { password },
      headers: { Origin: APP_ORIGIN },
    });
    expect(deleteRes.status()).toBe(200);

    // 5. Subsequent sign-in with deleted credentials must fail
    const signinAgain = await request.post("/api/auth/sign-in/email", {
      data: { email, password },
      headers: { Origin: APP_ORIGIN },
    });
    expect(signinAgain.status()).toBeGreaterThanOrEqual(400);
  });
});
