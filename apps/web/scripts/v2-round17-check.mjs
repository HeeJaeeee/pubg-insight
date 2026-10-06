#!/usr/bin/env node
/**
 * Round 17 against mocked APIs (production build: `npx next start -p 3107`):
 * - loading gate: an estimated time is on screen within ~6 s even when the matches are analysed
 *   and the wait is on weapon analysis or parts analysis (no server estimate at all)
 * - banned sign-in: social redirect (?error=BANNED_USER) and email sign-in (403 BANNED_USER) show
 *   "이용이 정지된 계정입니다" with the reason and end date; an unverifiable notice shows no details;
 *   the generic social-failure copy is never shown for a ban
 * - admin: PUBG usage panel shows limit / source / current minute / hourly bars and sets / clears
 *   the per-minute override
 */
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const fx = JSON.parse(readFileSync("src/v2/lab/fixtures/steam-Yy37768_Gunerge.json", "utf8"));
const NAME = fx.player.player_name;
const fail = [];
const check = (ok, msg) => {
  console.log(ok ? "PASS" : "FAIL", msg);
  if (!ok) fail.push(msg);
};
const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function mockPlayer(page, { slow }) {
  await page.route("**/api/auth/**", (r) => r.fulfill(json(null)));
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace(`/api/v1/players/steam/${encodeURIComponent(NAME)}`, "");
    if (p === "" || p === "/") return route.fulfill(json({ ...fx.player, analysis_eta_seconds: null }));
    if (p.startsWith("/seasons/current/ranked")) return route.fulfill(json(fx.ranked));
    if (p.startsWith("/seasons/current")) return route.fulfill(json(fx.season));
    if (p.startsWith("/lifetime")) return route.fulfill(json(fx.lifetime));
    if (p.startsWith("/matches")) return route.fulfill(json({ ...fx.matches, unresolved_match_count: 0 }));
    if (p.startsWith("/weapons") && !p.includes("attachments")) {
      if (slow === "weapons") await sleep(20_000);
      return route.fulfill(json({ ...fx.weapons, pending_match_count: 0 }));
    }
    if (p.includes("attachments")) {
      if (slow === "parts") await sleep(20_000);
      const id = decodeURIComponent(p.split("/")[2] ?? "");
      return route.fulfill(json(fx.attachments?.[id] ?? { platform: "steam", player_name: NAME, weapon_item_id: id, attachments: [] }));
    }
    if (url.pathname.startsWith("/api/v1/notices")) return route.fulfill(json({ items: [] }));
    return route.fulfill(json({ detail: { code: "NOT_MOCKED" } }, 404));
  });
}

const browser = await chromium.launch();
const playerUrl = `${origin}/v2/players/steam/${encodeURIComponent(NAME)}`;

for (const slow of ["weapons", "parts"]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  await mockPlayer(page, { slow });
  const t0 = Date.now();
  await page.goto(playerUrl, { waitUntil: "domcontentloaded" });
  await page.getByText("전적 불러오는 중").first().waitFor({ timeout: 20_000 });
  const eta = page.getByText(/남았습니다/);
  const shown = await eta.waitFor({ timeout: 7_000 }).then(() => true, () => false);
  const at = (Date.now() - t0) / 1000;
  const text = shown ? (await page.locator("aside").first().innerText()).replace(/\s+/g, " ") : "";
  check(shown && at <= 8, `slow ${slow}: estimated time shown after ${at.toFixed(1)} s (${text})`);
  if (slow === "weapons") await page.screenshot({ path: "test-results/r17-eta-weapons.png" });
  const first = shown ? Number((text.match(/(\d+)초/) ?? [])[1] ?? NaN) : NaN;
  await page.waitForTimeout(3_000);
  const later = (await page.locator("aside").first().innerText().catch(() => "")).replace(/\s+/g, " ");
  const second = Number((later.match(/(\d+)초/) ?? [])[1] ?? NaN);
  check(Number.isFinite(first) && Number.isFinite(second) && second < first, `slow ${slow}: the estimate counts down (${first} → ${second})`);
  const opened = await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 40_000 }).then(() => true, () => false);
  check(opened, `slow ${slow}: page opens once the section arrives`);
  await page.close();
}

/* ---------------------------------------------------------------- banned sign-in */
const TOKEN = "BAN1.eyJyZWFzb24iOiLthYzsiqTtirgifQ.sig";
async function mockBan(page, { valid }) {
  const seen = [];
  await page.route("**/api/account/ban-notice", async (route) => {
    seen.push(route.request().postDataJSON());
    return route.fulfill(valid ? json({ reason: "자동화된 대량 조회", expiresAt: "2026-10-05T00:00:00.000Z" }) : json({ code: "INVALID_NOTICE" }, 400));
  });
  await page.route("**/api/auth/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/sign-in/email")) return route.fulfill(json({ code: "BANNED_USER", message: TOKEN }, 403));
    return route.fulfill(json(null));
  });
  await page.route("**/api/v1/**", (r) => r.fulfill(json({ items: [] })));
  return seen;
}

{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" });
  const seen = await mockBan(page, { valid: true });
  const qs = `?error=oauth&error=BANNED_USER&error_description=${encodeURIComponent(TOKEN)}`;
  await page.goto(`${origin}/v2/login${qs}`, { waitUntil: "domcontentloaded" });
  await page.getByText("이용이 정지된 계정입니다.").waitFor({ timeout: 30_000 });
  await page.getByText("자동화된 대량 조회").waitFor({ timeout: 10_000 });
  const box = (await page.getByRole("alert").first().innerText()).replace(/\s+/g, " ");
  check(/정지 사유 자동화된 대량 조회/.test(box) && /정지 기한 2026년 10월 5일 .*까지/.test(box), `social redirect: reason and end date (${box})`);
  check(seen[0]?.token === TOKEN, "the notice is sent for verification");
  check((await page.getByText("소셜 로그인이 취소되었거나 실패했습니다").count()) === 0, "no generic social-failure copy for a ban");
  check((await page.locator('a[href^="mailto:"]').count()) >= 1, "contact address offered");
  await page.screenshot({ path: "test-results/r17-banned-social.png" });

  await page.goto(`${origin}/v2/login`, { waitUntil: "networkidle" }); // hydrated before submitting
  await page.getByLabel("이메일").fill("banned@example.com");
  await page.getByLabel("비밀번호").fill("correct-horse-battery-staple");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  const emailShown = await page.getByText("이용이 정지된 계정입니다.").waitFor({ timeout: 15_000 }).then(() => true, () => false);
  await page.getByText("자동화된 대량 조회").waitFor({ timeout: 10_000 }).catch(() => {});
  check(emailShown && (await page.getByText("자동화된 대량 조회").count()) === 1, "email sign-in: banned notice with the reason");
  check((await page.getByText("이메일 또는 비밀번호가 올바르지 않습니다").count()) === 0, "email sign-in: not shown as a wrong password");
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" });
  await mockBan(page, { valid: false });
  await page.goto(`${origin}/v2/login?error=oauth&error=BANNED_USER&error_description=${encodeURIComponent("Fake reason text")}`, { waitUntil: "domcontentloaded" });
  await page.getByText("이용이 정지된 계정입니다.").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
  check((await page.getByText("Fake reason text").count()) === 0 && (await page.getByText("정지 사유").count()) === 0, "an unverifiable notice shows no details");
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" });
  await mockBan(page, { valid: true });
  await page.goto(`${origin}/v2/login?error=oauth&error=access_denied`, { waitUntil: "domcontentloaded" });
  check(await page.getByText("소셜 로그인이 취소되었거나 실패했습니다").waitFor({ timeout: 30_000 }).then(() => true, () => false), "a real social failure still shows the failure copy");
  check((await page.getByText("이용이 정지된 계정입니다.").count()) === 0, "and no banned notice");
  await page.close();
}

/* ---------------------------------------------------------------- admin usage panel */
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, colorScheme: "dark" });
  const me = { id: "me", email: "admin@example.com", name: "운영자", role: "admin", twoFactorEnabled: true, emailVerified: true, banned: false, createdAt: "2026-09-20T00:00:00Z", termsVersion: "2026-10-01", ageConfirmed: true, termsAcceptedAt: "2026-09-20T00:00:00Z" };
  await page.route("**/api/auth/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/auth", "");
    if (path === "/get-session") return route.fulfill(json({ session: { id: "s1", userId: "me", token: "t" }, user: me }));
    if (path === "/token") return route.fulfill(json({ token: "service-jwt" }));
    if (path === "/admin/list-users") return route.fulfill(json({ users: [me], total: 1, limit: 25, offset: 0 }));
    return route.fulfill(json(null));
  });
  const now = Date.now();
  const hour = (i) => {
    const d = new Date(now - i * 3_600_000);
    return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}${String(d.getUTCHours()).padStart(2, "0")}`;
  };
  let override = null;
  const puts = [];
  const auth = [];
  const usage = () => ({
    available: true,
    limit_per_minute: override ?? 10,
    interactive_reserve: override ? Math.round(override * 0.3) : 3,
    limit_source: override ? "override" : "observed",
    configured_limit_per_minute: 10,
    override_limit_per_minute: override,
    observed_limit_per_minute: 10,
    observed_remaining: 3,
    observed_reset_at: Math.floor(now / 1000) + 40,
    observed_at: Math.floor(now / 1000) - 5,
    window_used: 7,
    blocked_seconds: 0,
    hourly: Array.from({ length: 24 }, (_, k) => {
      const i = 23 - k;
      return { hour: hour(i), metered: i === 2 ? 540 : (i * 37) % 300, matches: 20, telemetry: 18, throttled: i === 2 ? 4 : 0 };
    }),
  });
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/v1/admin/pubg-usage") {
      auth.push(route.request().headers().authorization);
      return route.fulfill(json(usage()));
    }
    if (url.pathname === "/api/v1/admin/pubg-usage/limit") {
      const body = route.request().postDataJSON();
      puts.push({ method: route.request().method(), body });
      override = body.limit_per_minute;
      return route.fulfill(json(usage()));
    }
    return route.fulfill(json({ items: [] }));
  });
  await page.goto(`${origin}/v2/admin/users`, { waitUntil: "domcontentloaded" });
  const panel = page.getByRole("region", { name: "PUBG 호출 사용량" });
  await panel.getByText("분당 한도", { exact: true }).waitFor({ timeout: 30_000 });
  const text = (await panel.innerText()).replace(/\s+/g, " ");
  check(/분당 한도 10회 PUBG 응답에서 자동 인식/.test(text), `limit and its source (${text.slice(0, 120)}…)`);
  check(/최근 1분 사용 7 \/ 10/.test(text) && (await panel.getByRole("meter").getAttribute("aria-valuenow")) === "70", "current minute usage + meter");
  check(/PUBG 기준 남은 횟수 3회/.test(text), "PUBG's remaining count");
  check((await panel.locator("ol li").count()) === 24 && (await panel.locator("ol li[data-throttled]").count()) === 1, "24 hourly bars, throttled hour marked");
  check(/가장 바빴던 시간의 평균은 분당 9회/.test(text), "busiest-hour per-minute average (540/60)");
  check(auth[0] === "Bearer service-jwt", "admin call carries the service token");
  await panel.getByLabel("분당 한도 직접 설정").fill("800");
  await panel.getByRole("button", { name: "적용" }).click();
  await panel.getByText(/분당 800회로 설정했습니다/).waitFor({ timeout: 10_000 });
  check(puts[0]?.method === "PUT" && puts[0].body.limit_per_minute === 800, "override sent as PUT 800");
  check(/분당 한도 800회 관리자가 직접 설정/.test((await panel.innerText()).replace(/\s+/g, " ")), "panel shows the override in force");
  await panel.screenshot({ path: "test-results/r17-usage.png" });
  await panel.getByRole("button", { name: "자동 인식으로 되돌리기" }).click();
  await panel.getByText(/직접 설정을 해제했습니다/).waitFor({ timeout: 10_000 });
  check(puts[1]?.body.limit_per_minute === null, "clearing sends null");
  await panel.getByLabel("분당 한도 직접 설정").fill("0");
  await panel.getByRole("button", { name: "적용" }).click();
  check(await panel.getByText("1에서 100,000 사이의 정수를 입력하세요.").waitFor({ timeout: 5_000 }).then(() => true, () => false) && puts.length === 2, "invalid value rejected before sending");
  const before = auth.length;
  await page.waitForTimeout(11_000);
  check(auth.length > before, `panel refreshes itself (${before} → ${auth.length} reads)`);
  await page.screenshot({ path: "test-results/r17-admin.png", fullPage: true });
  await page.close();
}

await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
