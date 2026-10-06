import { expect, test, type Page, type APIRequestContext } from "@playwright/test";
import { execSync } from "node:child_process";
import path from "node:path";

const MAILPIT_ORIGIN = process.env.MAILPIT_ORIGIN || "http://127.0.0.1:58025";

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
      const match = haystack.match(/https?:\/\/[^\s<>"']+\/api\/auth\/verify-email\?token=[^\s<>"']+/);
      if (match) return match[0].replaceAll("\\u0026", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for verification mail for ${email}`);
}

async function registerAndVerifyUser(
  request: APIRequestContext,
  email: string,
  password: string
): Promise<void> {
  const signup = await request.post("/api/auth/sign-up/email", {
    data: { name: "Phase 6 Tester", email, password, callbackURL: "/", termsVersion: "2026-10-01", ageConfirmed: true },
  });
  expect(signup.status()).toBe(200);

  const verifyUrl = new URL(await waitForVerificationUrl(email));
  const verify = await request.get(`${verifyUrl.pathname}${verifyUrl.search}`, {
    maxRedirects: 0,
  });
  expect([200, 302, 303, 307, 308]).toContain(verify.status());
}

async function loginViaUI(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.locator("#signin-email").fill(email);
  await page.locator("#signin-password").fill(password);
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL("/account");
}

test.describe("Phase 6 Authenticated Account Persistence & Cross-User Isolation E2E", () => {
  test.beforeAll(() => {
    // Seed deterministic fixture data into PostgreSQL
    const backendDir = path.resolve(__dirname, "../../../../backend");
    execSync("uv run python -m tests.test_phase5_vertical_slice", {
      cwd: backendDir,
      env: {
        ...process.env,
        DATABASE_URL:
          process.env.DATABASE_URL ||
          "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight",
      },
      stdio: "pipe",
    });
  });

  test.afterAll(() => {
    // Clean fixture data from PostgreSQL
    const backendDir = path.resolve(__dirname, "../../../../backend");
    execSync("uv run python -m tests.test_phase5_vertical_slice --clean", {
      cwd: backendDir,
      env: {
        ...process.env,
        DATABASE_URL:
          process.env.DATABASE_URL ||
          "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight",
      },
      stdio: "pipe",
    });
  });

  test.beforeEach(async ({ page }) => {
    // Proxy browser-side /api/v1 requests directly to real FastAPI test server on 58000
    await page.route("**/api/v1/**", async (route) => {
      if (page.isClosed()) return;
      const req = route.request();
      const url = new URL(req.url());
      const targetUrl = `http://127.0.0.1:58000${url.pathname}${url.search}`;
      try {
        const response = await route.fetch({
          url: targetUrl,
          method: req.method(),
          headers: req.headers(),
          postData: req.postData() ?? undefined,
        });
        if (!page.isClosed()) {
          await route.fulfill({ response });
        }
      } catch {
        // Ignore expected cancellation
      }
    });
  });

  test("proves signup -> player search -> favorite -> default -> history -> reload -> persistence", async ({
    page,
    request,
  }) => {
    const runId = `${Date.now().toString(36)}-${process.pid}`;
    const email = `phase6-user1-${runId}@local.pubg-insight.test`;
    const password = `Passphrase#P6#${runId}!secure`;

    // 1. Register & verify user
    await registerAndVerifyUser(request, email, password);

    // 2. Log in via UI
    await loginViaUI(page, email, password);

    // 3. Search and visit player page
    await page.goto("/players/steam/WiskyNINJA");
    await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();

    // 4. Toggle favorite: Add to favorites
    const favBtn = page.getByRole("button", { name: /Add to favorites|즐겨찾기 추가/i });
    await expect(favBtn).toBeVisible();
    await favBtn.click();
    await expect(page.getByRole("button", { name: /Remove favorite|즐겨찾기 해제/i })).toBeVisible();

    // 5. Set as default player
    const defaultBtn = page.getByRole("button", { name: /Set as default|기본 플레이어로 설정/i });
    await expect(defaultBtn).toBeVisible();
    await defaultBtn.click();
    await expect(page.getByRole("button", { name: /Clear default|기본 플레이어 해제/i })).toBeVisible();

    // 6. Navigate to home page and verify persisted items
    await page.goto("/");
    await expect(page.getByText("즐겨찾기:")).toBeVisible();
    await expect(page.getByText("기본 플레이어:")).toBeVisible();
    await expect(page.getByText("최근 검색:")).toBeVisible();
    await expect(page.getByRole("link", { name: "WiskyNINJA" }).first()).toBeVisible();

    // 7. Navigate to account page and change theme
    await page.goto("/account");
    await expect(page.getByRole("heading", { name: /설정/i })).toBeVisible();

    // 8. Reload page and confirm persisted state remains
    await page.reload();
    await expect(page.getByText("WiskyNINJA").first()).toBeVisible();

    // 9. Go to home page -> confirm state persists on home page
    await page.goto("/");
    await expect(page.getByRole("link", { name: "WiskyNINJA" }).first()).toBeVisible();
  });

  test("proves cross-user isolation: User 2 cannot access or view User 1 persistence", async ({
    browser,
    request,
  }) => {
    const runId = `${Date.now().toString(36)}-${process.pid}`;
    const email1 = `isolated-u1-${runId}@local.pubg-insight.test`;
    const email2 = `isolated-u2-${runId}@local.pubg-insight.test`;
    const password = `IsolationPass#${runId}!123`;

    // Register both users
    await registerAndVerifyUser(request, email1, password);
    await registerAndVerifyUser(request, email2, password);

    // User 1 signs in and favorites WiskyNINJA
    const context1 = await browser.newContext();
    const page1 = await context1.newPage();
    await page1.route("**/api/v1/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      try {
        const response = await route.fetch({
          url: `http://127.0.0.1:58000${url.pathname}${url.search}`,
          method: req.method(),
          headers: req.headers(),
          postData: req.postData() ?? undefined,
        });
        await route.fulfill({ response });
      } catch {
        // ignore
      }
    });

    await loginViaUI(page1, email1, password);
    await page1.goto("/players/steam/WiskyNINJA");
    await expect(page1.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
    const favBtn1 = page1.getByRole("button", { name: /Add to favorites|즐겨찾기 추가/i });
    await expect(favBtn1).toBeVisible();
    await favBtn1.click();
    await expect(page1.getByRole("button", { name: /Remove favorite|즐겨찾기 해제/i })).toBeVisible();

    // User 2 signs in in an isolated browser context
    const context2 = await browser.newContext();
    const page2 = await context2.newPage();
    await page2.route("**/api/v1/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      try {
        const response = await route.fetch({
          url: `http://127.0.0.1:58000${url.pathname}${url.search}`,
          method: req.method(),
          headers: req.headers(),
          postData: req.postData() ?? undefined,
        });
        await route.fulfill({ response });
      } catch {
        // ignore
      }
    });

    await loginViaUI(page2, email2, password);

    // User 2 visits home page: User 1's favorites and recent searches must NOT appear
    await page2.goto("/");
    await expect(page2.getByText("즐겨찾기:")).not.toBeVisible();
    await expect(page2.getByText("기본 플레이어:")).not.toBeVisible();

    // User 2 visits player page: favorite button is "Add to favorites", NOT "Remove favorite"
    await page2.goto("/players/steam/WiskyNINJA");
    await expect(page2.getByRole("button", { name: /Add to favorites|즐겨찾기 추가/i })).toBeVisible();
    await expect(page2.getByRole("button", { name: /Remove favorite|즐겨찾기 해제/i })).not.toBeVisible();

    await context1.close();
    await context2.close();
  });
});
