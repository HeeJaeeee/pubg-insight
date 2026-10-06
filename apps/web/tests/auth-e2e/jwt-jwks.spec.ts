import { expect, request as playwrightRequest, test, type APIRequestContext } from "@playwright/test";

const MAILPIT_ORIGIN = process.env.MAILPIT_ORIGIN || "http://127.0.0.1:58025";
const APP_ORIGIN = "http://127.0.0.1:3410";

type MailpitAddress = { Address?: string };
type MailpitListMessage = { ID?: string; Subject?: string; To?: MailpitAddress[] };
type MailpitList = { messages?: MailpitListMessage[] };

async function waitForVerificationUrl(email: string): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const list = (await (await fetch(`${MAILPIT_ORIGIN}/api/v1/messages`)).json()) as MailpitList;
    const message = list.messages?.find(
      (candidate) =>
        candidate.Subject === "[PUBG Insight] 이메일 인증 안내" &&
        candidate.To?.some((to) => to.Address?.toLowerCase() === email.toLowerCase()),
    );
    if (message?.ID) {
      const detail = (await (
        await fetch(`${MAILPIT_ORIGIN}/api/v1/message/${message.ID}`)
      ).json()) as Record<string, unknown>;
      const haystack = [detail.Text, detail.HTML, detail.TextBody, detail.HTMLBody, JSON.stringify(detail)]
        .filter((value): value is string => typeof value === "string")
        .join("\n");
      const match = haystack.match(/https?:\/\/[^\s<>"']+\/api\/auth\/verify-email\?token=[^\s<>"']+/);
      if (match) return match[0].replaceAll("\\u0026", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for verification mail for ${email}`);
}

function decodeJwtPart(token: string, index: 0 | 1): Record<string, unknown> {
  const part = token.split(".")[index];
  if (!part) throw new Error("JWT part missing");
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

async function createVerifiedSession(email: string, password: string): Promise<{ context: APIRequestContext; userId: string }> {
  const bootstrap = await playwrightRequest.newContext({
    baseURL: APP_ORIGIN,
    extraHTTPHeaders: { Origin: APP_ORIGIN },
  });
  const signup = await bootstrap.post("/api/auth/sign-up/email", {
    data: { name: "JWT E2E", email, password, callbackURL: "/", termsVersion: "2026-10-01", ageConfirmed: true },
  });
  expect(signup.status()).toBe(200);

  const verifyUrl = new URL(await waitForVerificationUrl(email));
  const verify = await bootstrap.get(`${verifyUrl.pathname}${verifyUrl.search}`, { maxRedirects: 0 });
  expect([200, 302, 303, 307, 308]).toContain(verify.status());

  const signin = await bootstrap.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(signin.status()).toBe(200);
  const signinBody = (await signin.json()) as Record<string, unknown>;
  const userId = String((signinBody.user as Record<string, unknown>).id);
  return { context: bootstrap, userId };
}

test("Better Auth issues short-lived service JWTs and exposes only public JWKS", async ({ request }) => {
  const runId = `${Date.now().toString(36)}-${process.pid}`;
  const email = `jwt-${runId}@local.pubg-insight.test`;
  const password = `PUBG Insight JWT passphrase ${runId}`;
  const { context, userId } = await createVerifiedSession(email, password);

  const jwksResponse = await request.get("/api/auth/jwks");
  expect(jwksResponse.status()).toBe(200);
  const jwks = (await jwksResponse.json()) as { keys?: Array<Record<string, unknown>> };
  expect(jwks.keys?.length).toBeGreaterThan(0);
  const publicKey = jwks.keys![0]!;
  expect(publicKey.kid).toEqual(expect.any(String));
  expect(publicKey.alg).toBe("EdDSA");
  expect(publicKey.kty).toBe("OKP");
  expect(publicKey.crv).toBe("Ed25519");
  expect(publicKey.x).toEqual(expect.any(String));
  for (const privateField of ["d", "p", "q", "dp", "dq", "qi"] as const) {
    expect(publicKey).not.toHaveProperty(privateField);
  }

  const tokenResponse = await context.get("/api/auth/token");
  expect(tokenResponse.status()).toBe(200);
  const token = String(((await tokenResponse.json()) as Record<string, unknown>).token);
  expect(token.split(".")).toHaveLength(3);

  const header = decodeJwtPart(token, 0);
  const payload = decodeJwtPart(token, 1);
  expect(header.alg).toBe("EdDSA");
  expect(header.kid).toEqual(expect.any(String));
  expect(jwks.keys?.some((key) => key.kid === header.kid)).toBe(true);
  expect(payload.iss).toBe(APP_ORIGIN);
  expect(payload.aud).toBe("pubg-insight-api");
  expect(payload.sub).toBe(userId);

  const now = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp);
  expect(exp).toBeGreaterThan(now);
  expect(exp - now).toBeLessThanOrEqual(15 * 60);
  expect(exp - now).toBeGreaterThan(13 * 60);

  const anonymous = await request.get("/api/auth/token");
  expect([401, 403]).toContain(anonymous.status());

  await context.dispose();
});

test("session listing and revocation allow revoking specific sessions while keeping the caller active", async ({ request }) => {
  const runId = `${Date.now().toString(36)}-${process.pid}`;
  const email = `sessions-${runId}@local.pubg-insight.test`;
  const password = `PUBG Insight session passphrase ${runId}`;
  const { context: sessionA } = await createVerifiedSession(email, password);

  const sessionB = await playwrightRequest.newContext({
    baseURL: APP_ORIGIN,
    extraHTTPHeaders: { Origin: APP_ORIGIN },
  });
  const signinB = await sessionB.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(signinB.status()).toBe(200);

  const listResponse = await sessionA.get("/api/auth/list-sessions");
  expect(listResponse.status()).toBe(200);
  const sessions = (await listResponse.json()) as Array<{ id: string; token: string }>;
  expect(sessions.length).toBeGreaterThanOrEqual(2);

  const currentSessionA = (await (await sessionA.get("/api/auth/get-session")).json()) as { session: { token: string } };
  const targetSessionB = sessions.find((s) => s.token !== currentSessionA.session.token);
  expect(targetSessionB).toBeDefined();

  const revokeResponse = await sessionA.post("/api/auth/revoke-session", {
    data: { token: targetSessionB!.token },
  });
  expect(revokeResponse.status()).toBe(200);

  const checkB = (await (await sessionB.get("/api/auth/get-session")).json()) as unknown;
  expect(checkB).toBeNull();

  const checkA = (await (await sessionA.get("/api/auth/get-session")).json()) as { user?: { email?: string } };
  expect(checkA?.user?.email).toBe(email);

  await sessionA.dispose();
  await sessionB.dispose();
});

