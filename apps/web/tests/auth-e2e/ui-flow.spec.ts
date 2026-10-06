import { expect, test } from "@playwright/test";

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

test.describe("Full Auth & Account UI Browser Lifecycle on Local Fast", () => {
  test("public home page is accessible unauthenticated", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "PUBG Insight" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "플레이어 닉네임" })).toBeVisible();
    const homeSubject = page.getByRole("img", { name: "M416 공식 렌더" });
    await expect(homeSubject).toBeVisible();
    await expect(homeSubject).toHaveAttribute("src", /\/assets\/weapons\/rich\/m416\.webp/);
    await expect(page.getByRole("link", { name: "로그인" })).toBeVisible();
    await expect(page.getByRole("link", { name: "회원가입" })).toBeVisible();
  });

  test("Kakao OAuth gate creates the official PKCE authorization request without leaking the client secret", async ({ page }) => {
    await page.route("https://kauth.kakao.com/oauth/authorize**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><title>Kakao OAuth Fixture</title>",
      });
    });

    await page.goto("/login");
    const kakao = page.getByRole("button", { name: "카카오톡으로 계속하기" });
    await expect(kakao).toBeVisible();

    const authorizationRequest = page.waitForRequest((request) =>
      request.url().startsWith("https://kauth.kakao.com/oauth/authorize"),
    );
    await kakao.click();

    const request = await authorizationRequest;
    const authorizationUrl = new URL(request.url());

    expect(authorizationUrl.searchParams.get("response_type")).toBe("code");
    expect(authorizationUrl.searchParams.get("client_id")).toBe("fixture-kakao-rest-api-key");
    expect(authorizationUrl.searchParams.get("redirect_uri")).toBe(
      `${APP_ORIGIN}/api/auth/callback/kakao`,
    );
    expect(authorizationUrl.searchParams.get("scope")).toContain("account_email");
    expect(authorizationUrl.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authorizationUrl.searchParams.get("code_challenge")).toBeTruthy();
    expect(authorizationUrl.searchParams.has("client_secret")).toBe(false);
  });

  test("full browser flow: signup -> mail verification -> signin -> account page -> password reset", async ({ page }) => {
    const runId = `${Date.now().toString(36)}-${process.pid}`;
    const email = `browser-flow-${runId}@local.pubg-insight.test`;
    const credentials = {
      before: `${runId}-${runId}-before`,
      after: `${runId}-${runId}-after`,
    };

    // 1. Signup via browser form
    await page.goto("/signup");
    await page.getByLabel(/이름/i).fill("Browser Flow User");
    await page.getByLabel(/이메일/i).fill(email);
    await page.getByLabel(/비밀번호/i).fill(credentials.before);
    await page.getByRole("checkbox", { name: /이용약관에 동의/ }).check();
    await page.getByRole("checkbox", { name: /만 14세 이상/ }).check();
    await page.getByRole("button", { name: "회원가입" }).click();

    // Verify verification-pending UI appears
    await expect(page.getByText(/인증 메일이 발송되었습니다/i)).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();

    // 2. Extract verification link from real Mailpit and verify
    const verifyRawUrl = await waitForMailUrl(email, "[PUBG Insight] 이메일 인증 안내", "/api/auth/verify-email");
    const verifyUrl = new URL(verifyRawUrl);
    // Replace URL port/origin with APP_ORIGIN (3410)
    await page.goto(`${APP_ORIGIN}${verifyUrl.pathname}${verifyUrl.search}`);

    // 3. Login via browser form
    await page.goto("/login");
    await page.getByLabel(/이메일/i).fill(email);
    await page.getByLabel(/비밀번호/i).fill(credentials.before);
    await page.getByRole("button", { name: "로그인" }).click();

    // Expect redirect to /account
    await page.waitForURL("**/account");
    await expect(page.getByRole("heading", { name: "로그인된 세션" })).toBeVisible();
    await expect(page.getByText("현재 세션")).toBeVisible();
    await expect(page.getByRole("heading", { name: "연동된 계정" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /2단계 인증/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: "계정 삭제" })).toBeVisible();

    // 4. Request password reset via browser form
    await page.goto("/reset-password");
    await page.getByLabel(/이메일/i).fill(email);
    await page.getByRole("button", { name: "재설정 링크 받기" }).click();

    // Expect generic confirmation
    await expect(page.getByText(/이메일이 등록되어 있다면 재설정 링크가 전송되었습니다/i)).toBeVisible();

    // 5. Retrieve reset URL from Mailpit
    const resetRawUrl = await waitForMailUrl(email, "[PUBG Insight] 비밀번호 재설정 안내", "/api/auth/reset-password/");
    const resetUrl = new URL(resetRawUrl);
    // Trigger reset callback to obtain the redirect with token
    const callbackRes = await page.request.get(`${APP_ORIGIN}${resetUrl.pathname}${resetUrl.search}`, {
      maxRedirects: 0,
    });
    const redirectLocation = callbackRes.headers().location;
    expect(redirectLocation).toBeTruthy();
    const resetPageUrl = new URL(redirectLocation!, APP_ORIGIN);

    // 6. Navigate to reset page with token and reset password
    await page.goto(`${APP_ORIGIN}${resetPageUrl.pathname}${resetPageUrl.search}`);
    await page.getByLabel(/새 비밀번호/i).fill(credentials.after);
    await page.getByRole("button", { name: "비밀번호 재설정" }).click();

    // Expect redirect to login
    await page.waitForURL("**/login");

    // 7. Verify sign-in with old password fails
    await page.getByLabel(/이메일/i).fill(email);
    await page.getByLabel(/비밀번호/i).fill(credentials.before);
    await page.getByRole("button", { name: "로그인" }).click();
    await expect(page.getByText("이메일 또는 비밀번호가 올바르지 않습니다.")).toBeVisible();

    // 8. Sign in with new password succeeds
    await page.getByLabel(/비밀번호/i).fill(credentials.after);
    await page.getByRole("button", { name: "로그인" }).click();
    await page.waitForURL("**/account");
    await expect(page.getByRole("heading", { name: "로그인된 세션" })).toBeVisible();

    // 9. Kakao linking is exposed only under the enabled test gate and uses the same official OAuth boundary.
    const kakaoLink = page.getByRole("button", { name: "Kakao 연동" });
    await expect(kakaoLink).toBeVisible();
    await page.route("https://kauth.kakao.com/oauth/authorize**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><title>Kakao Link Fixture</title>",
      });
    });
    const linkAuthorizationRequest = page.waitForRequest((request) =>
      request.url().startsWith("https://kauth.kakao.com/oauth/authorize"),
    );
    await kakaoLink.click();
    const linkRequest = await linkAuthorizationRequest;
    const linkAuthorizationUrl = new URL(linkRequest.url());
    expect(linkAuthorizationUrl.searchParams.get("client_id")).toBe("fixture-kakao-rest-api-key");
    expect(linkAuthorizationUrl.searchParams.get("redirect_uri")).toBe(
      `${APP_ORIGIN}/api/auth/callback/kakao`,
    );
    expect(linkAuthorizationUrl.searchParams.has("client_secret")).toBe(false);
  });
});
