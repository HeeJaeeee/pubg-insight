import { expect, test } from "@playwright/test";

const MAILPIT_ORIGIN = process.env.MAILPIT_ORIGIN || "http://127.0.0.1:58025";
const APP_ORIGIN = "http://127.0.0.1:3410";

type MailpitAddress = { Address?: string };
type MailpitListMessage = {
  ID?: string;
  Subject?: string;
  To?: MailpitAddress[];
};
type MailpitList = { messages?: MailpitListMessage[] };

async function waitForVerificationUrl(email: string): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const listResponse = await fetch(`${MAILPIT_ORIGIN}/api/v1/messages`);
    expect(listResponse.ok).toBe(true);
    const list = (await listResponse.json()) as MailpitList;
    const message = list.messages?.find(
      (candidate) =>
        candidate.Subject === "[PUBG Insight] 이메일 인증 안내" &&
        candidate.To?.some((to) => to.Address?.toLowerCase() === email.toLowerCase()),
    );
    if (message?.ID) {
      const detailResponse = await fetch(`${MAILPIT_ORIGIN}/api/v1/message/${message.ID}`);
      expect(detailResponse.ok).toBe(true);
      const detail = (await detailResponse.json()) as Record<string, unknown>;
      const haystack = [detail.Text, detail.HTML, detail.TextBody, detail.HTMLBody, JSON.stringify(detail)]
        .filter((value): value is string => typeof value === "string")
        .join("\n");
      const match = haystack.match(/https?:\/\/[^\s<>"']+\/api\/auth\/verify-email\?token=[^\s<>"']+/);
      if (match) return match[0].replaceAll("\\u0026", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for Mailpit verification message for ${email}`);
}

function genericErrorShape(body: unknown): { code?: unknown; message?: unknown } {
  if (!body || typeof body !== "object") return {};
  const record = body as Record<string, unknown>;
  return { code: record.code, message: record.message };
}

test("Local Fast email/password lifecycle uses real Mailpit and generic auth failures", async ({ request }) => {
  const runId = `${Date.now().toString(36)}-${process.pid}`;
  const email = `phase3-${runId}@local.pubg-insight.test`;
  const missingEmail = `missing-${runId}@local.pubg-insight.test`;
  const password = `PUBG Insight passphrase ${runId} with spaces`;
  const signup = {
    name: "Phase 3 E2E",
    email,
    password,
    callbackURL: "/",
    termsVersion: "2026-10-01",
    ageConfirmed: true,
  };

  const signupResponse = await request.post("/api/auth/sign-up/email", {
    data: signup,
    headers: { Origin: APP_ORIGIN },
  });
  expect(signupResponse.status()).toBe(200);
  const signupBody = (await signupResponse.json()) as Record<string, unknown>;
  expect(signupBody.token).toBeNull();
  expect((signupBody.user as Record<string, unknown>).emailVerified).toBe(false);

  const sessionAfterSignup = await request.get("/api/auth/get-session");
  expect(await sessionAfterSignup.json()).toBeNull();

  const duplicateResponse = await request.post("/api/auth/sign-up/email", {
    data: signup,
    headers: { Origin: APP_ORIGIN },
  });
  expect(duplicateResponse.status()).toBe(signupResponse.status());
  const duplicateBody = (await duplicateResponse.json()) as Record<string, unknown>;
  expect(duplicateBody.token).toBeNull();
  expect(Object.keys(duplicateBody).sort()).toEqual(Object.keys(signupBody).sort());
  expect((duplicateBody.user as Record<string, unknown>).email).toBe(email);
  expect((duplicateBody.user as Record<string, unknown>).emailVerified).toBe(false);
  expect(duplicateBody).not.toHaveProperty("code");
  expect(duplicateBody).not.toHaveProperty("message");

  const wrongPasswordResponse = await request.post("/api/auth/sign-in/email", {
    data: { email, password: `${password} wrong` },
    headers: { Origin: APP_ORIGIN },
  });
  const missingUserResponse = await request.post("/api/auth/sign-in/email", {
    data: { email: missingEmail, password: `${password} wrong` },
    headers: { Origin: APP_ORIGIN },
  });
  expect(wrongPasswordResponse.status()).toBe(401);
  expect(missingUserResponse.status()).toBe(401);
  expect(genericErrorShape(await wrongPasswordResponse.json())).toEqual(
    genericErrorShape(await missingUserResponse.json()),
  );

  const unverifiedResponse = await request.post("/api/auth/sign-in/email", {
    data: { email, password },
    headers: { Origin: APP_ORIGIN },
  });
  expect(unverifiedResponse.status()).toBe(403);
  expect(await (await request.get("/api/auth/get-session")).json()).toBeNull();

  const verificationUrl = new URL(await waitForVerificationUrl(email));
  expect(verificationUrl.origin).toBe(APP_ORIGIN);
  const verificationResponse = await request.get(
    `${verificationUrl.pathname}${verificationUrl.search}`,
    { maxRedirects: 0 },
  );
  expect([200, 302, 303, 307, 308]).toContain(verificationResponse.status());

  const signinResponse = await request.post("/api/auth/sign-in/email", {
    data: { email, password },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signinResponse.status()).toBe(200);
  const sessionCookie = signinResponse
    .headersArray()
    .filter((header) => header.name.toLowerCase() === "set-cookie")
    .map((header) => header.value)
    .find((value) => value.includes("session_token"));
  expect(sessionCookie).toBeTruthy();
  expect(sessionCookie).toContain("HttpOnly");
  expect(sessionCookie).toContain("SameSite=Lax");
  expect(sessionCookie).toContain("Path=/");
  expect(sessionCookie).not.toMatch(/(?:^|;\s*)Domain=/i);
  expect(sessionCookie).not.toMatch(/(?:^|;\s*)Secure(?:;|$)/i);

  const signinBody = (await signinResponse.json()) as Record<string, unknown>;
  expect(typeof signinBody.token).toBe("string");
  expect((signinBody.user as Record<string, unknown>).email).toBe(email);

  const authenticatedSession = await request.get("/api/auth/get-session");
  expect(authenticatedSession.status()).toBe(200);
  const sessionBody = (await authenticatedSession.json()) as Record<string, unknown>;
  expect((sessionBody.user as Record<string, unknown>).email).toBe(email);

  const signoutResponse = await request.post("/api/auth/sign-out", {
    data: {},
    headers: { Origin: APP_ORIGIN },
  });
  expect(signoutResponse.status()).toBe(200);
  expect(await (await request.get("/api/auth/get-session")).json()).toBeNull();
});
