#!/usr/bin/env node
/**
 * Round-8 checks + screenshots: v2 auth screens, consent gate, account, legal pages, 404
 * (1440 / 390). Signed-in states use mocked /api/auth + /api/v1/me responses (no real account).
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const out = join(process.cwd(), "test-results", "v2-approval");
mkdirSync(out, { recursive: true });
const fail = [];
const check = (ok, msg) => {
  console.log(ok ? "PASS" : "FAIL", msg);
  if (!ok) fail.push(msg);
};
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const user = (consent) => ({
  id: "u-lab",
  name: "랩 테스터",
  email: "tester@example.test",
  emailVerified: true,
  createdAt: "2026-09-01T00:00:00Z",
  updatedAt: "2026-09-01T00:00:00Z",
  role: "user",
  twoFactorEnabled: false,
  ...(consent ? { termsVersion: "2026-10-01", ageConfirmed: true, termsAcceptedAt: "2026-09-28T00:00:00Z" } : { termsVersion: null, ageConfirmed: null }),
});

async function mockSignedIn(page, consent) {
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/auth/get-session*", (r) => r.fulfill(json({ session: { id: "s1", token: "t1", userId: "u-lab", expiresAt: "2026-10-05T00:00:00Z" }, user: user(consent) })));
  await page.route("**/api/auth/list-sessions*", (r) =>
    r.fulfill(
      json([
        { id: "s1", token: "t1", userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0", ipAddress: "203.0.113.7", createdAt: "2026-09-28T01:00:00Z" },
        { id: "s2", token: "t2", userAgent: "Mozilla/5.0 (iPhone) Safari/604.1", ipAddress: "198.51.100.4", createdAt: "2026-09-26T12:00:00Z" },
      ]),
    ),
  );
  await page.route("**/api/auth/list-accounts*", (r) => r.fulfill(json([{ id: "a1", providerId: "credential", accountId: "u-lab" }, { id: "a2", providerId: "google", accountId: "g-1" }])));
  await page.route("**/api/auth/token*", (r) => r.fulfill(json({ token: "lab.jwt.token" })));
  await page.route("**/api/v1/me/preferences*", (r) => r.fulfill(json({ theme_mode: "dark", default_player: { platform: "steam", account_id: "account.g", player_name: "Yy37768_Gunerge" } })));
  await page.route("**/api/v1/me/favorites*", (r) =>
    r.fulfill(json({ items: [{ platform: "steam", account_id: "account.c", player_name: "chocoTaco", created_at: "2026-09-20T00:00:00Z" }, { platform: "kakao", account_id: "account.k", player_name: "카카오플레이어", created_at: "2026-09-21T00:00:00Z" }] })),
  );
  await page.route("**/api/v1/me/history*", (r) =>
    r.fulfill(json({ items: ["Yy37768_Gunerge", "chocoTaco", "WiskyNINJA"].map((n, i) => ({ platform: "steam", account_id: `account.h${i}`, player_name: n, last_searched_at: "2026-09-27T00:00:00Z", search_count: 3 - i })) })),
  );
  await page.route("**/api/v1/me/comparisons*", (r) =>
    r.fulfill(json({ items: [{ comparison_id: "c1", title: "M416 vs Beryl", comparison_kind: "weapon", platform: "steam", account_id: "account.g", player_name: "Yy37768_Gunerge", parent_weapon_item_id: null, item_ids: ["a", "b"], created_at: "2026-09-25T00:00:00Z", updated_at: "2026-09-25T00:00:00Z" }] })),
  );
}

const browser = await chromium.launch();
for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
  const shot = async (name) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(out, `r8-${name}-${vp}.png`), fullPage: vp === "390" ? false : false });
    check((await overflow(page)) <= 0, `${vp} ${name} no horizontal overflow`);
  };

  await page.goto(`${origin}/v2/login`, { waitUntil: "networkidle", timeout: 120_000 });
  check(await page.getByRole("button", { name: "Google로 계속하기" }).isVisible(), `${vp} login shows provider buttons`);
  check(await page.getByLabel("이메일").isVisible(), `${vp} login shows email field`);
  await shot("login");

  await page.goto(`${origin}/v2/signup`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "가입하고 인증 메일 받기" }).click();
  check(await page.getByText("필수 항목에 모두 동의해야 가입할 수 있습니다.").isVisible(), `${vp} signup blocks without required consent`);
  check((await page.getByRole("checkbox").count()) === 2, `${vp} signup has 2 required checkboxes`);
  await shot("signup");

  await page.goto(`${origin}/v2/reset-password`, { waitUntil: "networkidle" });
  await shot("reset");
  await page.goto(`${origin}/v2/reset-password?error=INVALID_TOKEN`, { waitUntil: "networkidle" });
  check(await page.getByText("링크를 쓸 수 없습니다").isVisible(), `${vp} reset shows expired state`);
  await page.goto(`${origin}/v2/verified`, { waitUntil: "networkidle" });
  check(await page.getByText("이메일 인증 완료").isVisible(), `${vp} verified page`);

  await page.goto(`${origin}/v2/privacy`, { waitUntil: "networkidle" });
  check(await page.getByRole("heading", { name: "개인정보 처리방침", level: 1 }).isVisible(), `${vp} privacy page`);
  check((await page.locator("section[id]").count()) >= 14, `${vp} privacy has all sections`);
  await shot("privacy");
  const footer = page.locator("footer").getByRole("link", { name: "개인정보 처리방침" });
  check(await footer.isVisible(), `${vp} footer links privacy policy`);
  await page.goto(`${origin}/v2/terms`, { waitUntil: "networkidle" });
  await shot("terms");

  await page.goto(`${origin}/v2/no-such-page`, { waitUntil: "networkidle" });
  check(await page.getByText("페이지를 찾을 수 없습니다").isVisible(), `${vp} v2 404`);
  await shot("404");

  // consent gate: signed-in social user without consent is sent to /v2/welcome
  const ctx = await browser.newContext({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
  const gated = await ctx.newPage();
  await mockSignedIn(gated, false);
  await gated.goto(`${origin}/v2/account`, { waitUntil: "networkidle" });
  await gated.waitForURL(/\/v2\/welcome/, { timeout: 30_000 });
  check(/\/v2\/welcome\?next=%2Fv2%2Faccount/.test(gated.url()), `${vp} consent gate redirects to welcome with next`);
  await gated.waitForTimeout(400);
  await gated.screenshot({ path: join(out, `r8-welcome-${vp}.png`) });
  await ctx.close();

  const ctx2 = await browser.newContext({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
  const acct = await ctx2.newPage();
  await mockSignedIn(acct, true);
  await acct.goto(`${origin}/v2/account`, { waitUntil: "networkidle" });
  await acct.getByRole("heading", { name: "랩 테스터", level: 1 }).waitFor({ timeout: 30_000 });
  check(await acct.getByText("chocoTaco").first().isVisible(), `${vp} account lists favorites`);
  check(await acct.getByText("M416 vs Beryl").isVisible(), `${vp} account lists saved comparisons`);
  check(await acct.getByRole("button", { name: "회원 탈퇴" }).isVisible(), `${vp} account has delete`);
  check((await overflow(acct)) <= 0, `${vp} account no horizontal overflow`);
  await acct.waitForTimeout(400);
  await acct.screenshot({ path: join(out, `r8-account-${vp}.png`), fullPage: true });
  await ctx2.close();
  await page.close();
}
await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
