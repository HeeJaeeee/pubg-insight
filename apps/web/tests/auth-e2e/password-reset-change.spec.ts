import { expect, request as playwrightRequest, test, type APIRequestContext } from "@playwright/test";

const MAILPIT_ORIGIN = process.env.MAILPIT_ORIGIN || "http://127.0.0.1:58025";
const APP_ORIGIN = "http://127.0.0.1:3410";

type MailpitAddress = { Address?: string };
type MailpitListMessage = { ID?: string; Subject?: string; To?: MailpitAddress[] };
type MailpitList = { messages?: MailpitListMessage[] };

async function waitForMailUrl(email: string, subject: string, requiredPath: string): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const listResponse = await fetch(`${MAILPIT_ORIGIN}/api/v1/messages`);
    expect(listResponse.ok).toBe(true);
    const list = (await listResponse.json()) as MailpitList;
    const message = list.messages?.find(
      (candidate) =>
        candidate.Subject === subject &&
        candidate.To?.some((to) => to.Address?.toLowerCase() === email.toLowerCase()),
    );
    if (message?.ID) {
      const detailResponse = await fetch(`${MAILPIT_ORIGIN}/api/v1/message/${message.ID}`);
      expect(detailResponse.ok).toBe(true);
      const detail = (await detailResponse.json()) as Record<string, unknown>;
      const haystack = [detail.Text, detail.HTML, detail.TextBody, detail.HTMLBody, JSON.stringify(detail)]
        .filter((value): value is string => typeof value === "string")
        .join("\n");
      const urls = haystack.match(/https?:\/\/[^\s<>"']+/g) ?? [];
      const matched = urls.find((candidate) => candidate.includes(requiredPath));
      if (matched) return matched.replaceAll("\\u0026", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for ${subject} mail for ${email}`);
}

async function verifyNewUser(request: APIRequestContext, email: string, password: string) {
  const signup = await request.post("/api/auth/sign-up/email", {
    data: { name: "Reset E2E", email, password, callbackURL: "/", termsVersion: "2026-10-01", ageConfirmed: true },
    headers: { Origin: APP_ORIGIN },
  });
  expect(signup.status()).toBe(200);

  const verifyUrl = new URL(
    await waitForMailUrl(email, "[PUBG Insight] 이메일 인증 안내", "/api/auth/verify-email"),
  );
  const verified = await request.get(`${verifyUrl.pathname}${verifyUrl.search}`, { maxRedirects: 0 });
  expect([200, 302, 303, 307, 308]).toContain(verified.status());
}

async function createSignedInContext(email: string, password: string): Promise<APIRequestContext> {
  const context = await playwrightRequest.newContext({
    baseURL: APP_ORIGIN,
    extraHTTPHeaders: { Origin: APP_ORIGIN },
  });
  const response = await context.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(response.status()).toBe(200);
  return context;
}

test("password reset is generic, one-time, and revokes every existing session", async ({ request }) => {
  const runId = `${Date.now().toString(36)}-${process.pid}`;
  const email = `reset-${runId}@local.pubg-insight.test`;
  const missingEmail = `missing-reset-${runId}@local.pubg-insight.test`;
  const oldPassword = `PUBG Insight old passphrase ${runId}`;
  const resetPassword = `PUBG Insight reset passphrase ${runId}`;

  await verifyNewUser(request, email, oldPassword);
  const sessionA = await createSignedInContext(email, oldPassword);
  const sessionB = await createSignedInContext(email, oldPassword);

  const existingRequest = await request.post("/api/auth/request-password-reset", {
    data: { email, redirectTo: "/reset-password" },
    headers: { Origin: APP_ORIGIN },
  });
  const missingRequest = await request.post("/api/auth/request-password-reset", {
    data: { email: missingEmail, redirectTo: "/reset-password" },
    headers: { Origin: APP_ORIGIN },
  });
  expect(existingRequest.status()).toBe(200);
  expect(missingRequest.status()).toBe(200);
  expect(await existingRequest.json()).toEqual(await missingRequest.json());

  const resetMailUrl = new URL(
    await waitForMailUrl(email, "[PUBG Insight] 비밀번호 재설정 안내", "/api/auth/reset-password/"),
  );
  const resetCallback = await request.get(`${resetMailUrl.pathname}${resetMailUrl.search}`, {
    maxRedirects: 0,
  });
  expect([302, 303, 307, 308]).toContain(resetCallback.status());
  const location = resetCallback.headers().location;
  expect(location).toBeTruthy();
  const resetPageUrl = new URL(location!, APP_ORIGIN);
  expect(resetPageUrl.pathname).toBe("/reset-password");
  const token = resetPageUrl.searchParams.get("token");
  expect(token).toBeTruthy();

  const resetResponse = await request.post("/api/auth/reset-password", {
    data: { newPassword: resetPassword, token },
    headers: { Origin: APP_ORIGIN },
  });
  expect(resetResponse.status()).toBe(200);
  expect(await resetResponse.json()).toEqual({ status: true });

  expect(await (await sessionA.get("/api/auth/get-session")).json()).toBeNull();
  expect(await (await sessionB.get("/api/auth/get-session")).json()).toBeNull();

  const oldPasswordSignin = await request.post("/api/auth/sign-in/email", {
    data: { email, password: oldPassword },
    headers: { Origin: APP_ORIGIN },
  });
  expect(oldPasswordSignin.status()).toBe(401);

  const newPasswordSignin = await request.post("/api/auth/sign-in/email", {
    data: { email, password: resetPassword },
    headers: { Origin: APP_ORIGIN },
  });
  expect(newPasswordSignin.status()).toBe(200);

  const reusedToken = await request.post("/api/auth/reset-password", {
    data: { newPassword: `${resetPassword} reused`, token },
    headers: { Origin: APP_ORIGIN },
  });
  expect(reusedToken.status()).toBe(400);

  await sessionA.dispose();
  await sessionB.dispose();
});

test("change-password defaults to revoking other sessions while preserving the current session", async ({ request }) => {
  const runId = `${Date.now().toString(36)}-${process.pid}`;
  const email = `change-${runId}@local.pubg-insight.test`;
  const currentPassword = `PUBG Insight current passphrase ${runId}`;
  const changedPassword = `PUBG Insight changed passphrase ${runId}`;

  await verifyNewUser(request, email, currentPassword);
  const sessionA = await createSignedInContext(email, currentPassword);
  const sessionB = await createSignedInContext(email, currentPassword);

  const change = await sessionA.post("/api/auth/change-password", {
    data: { currentPassword, newPassword: changedPassword },
  });
  expect(change.status()).toBe(200);
  const changeBody = (await change.json()) as Record<string, unknown>;
  expect(typeof changeBody.token).toBe("string");

  const currentSession = (await (await sessionA.get("/api/auth/get-session")).json()) as Record<string, unknown>;
  expect((currentSession.user as Record<string, unknown>).email).toBe(email);
  expect(await (await sessionB.get("/api/auth/get-session")).json()).toBeNull();

  const oldPasswordSignin = await request.post("/api/auth/sign-in/email", {
    data: { email, password: currentPassword },
    headers: { Origin: APP_ORIGIN },
  });
  expect(oldPasswordSignin.status()).toBe(401);
  const newPasswordSignin = await request.post("/api/auth/sign-in/email", {
    data: { email, password: changedPassword },
    headers: { Origin: APP_ORIGIN },
  });
  expect(newPasswordSignin.status()).toBe(200);

  await sessionA.dispose();
  await sessionB.dispose();
});
