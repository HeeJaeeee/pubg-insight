#!/usr/bin/env node
/**
 * Round 12 screens with mocked APIs: notices (public + admin editor), home notice strip,
 * leaderboard (평균 킬, no mode tabs, only live regions), player header platform mark.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const out = join(process.cwd(), "test-results", "v2-approval");
mkdirSync(out, { recursive: true });
const fx = JSON.parse(readFileSync("src/v2/lab/fixtures/steam-Yy37768_Gunerge.json", "utf8"));
const fail = [];
const check = (ok, msg) => {
  console.log(ok ? "PASS" : "FAIL", msg);
  if (!ok) fail.push(msg);
};
const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const now = new Date().toISOString();
const notices = [
  { notice_id: "n1", title: "9월 29일 서버 점검 안내", body: "09:00 ~ 10:00 동안 전적 갱신이 잠시 멈춥니다.\n점검 후 자동으로 다시 반영됩니다.", pinned: true, published: true, published_at: now, created_at: now, updated_at: now },
  { notice_id: "n2", title: "리더보드 개편", body: "지역별 랭크 리더보드를 새로 정리했습니다.", pinned: false, published: true, published_at: now, created_at: now, updated_at: now },
];
const admin = { id: "u1", name: "운영자", email: "admin@example.com", emailVerified: true, role: "admin", twoFactorEnabled: true, createdAt: now, updatedAt: now, termsVersion: "2026-10-01", ageConfirmed: true, termsAcceptedAt: now };
const board = {
  shard: "pc-as", season_id: "s", game_mode: "squad-fpp", updated_at: now,
  entries: Array.from({ length: 30 }, (_, i) => ({ rank: i + 1, account_id: `a${i}`, player_name: `Ranker_${i + 1}`, rank_points: 6300 - i * 9, tier: "Survivor", sub_tier: "1", games: 170, wins: 100 - i, kills: 300 + i, kda: null, average_kills: 2.8 - i * 0.01, average_damage: 300, average_rank: 3.4 })),
};

async function mock(page, { signedIn = false } = {}) {
  await page.route("**/api/auth/**", (r) => {
    const u = r.request().url();
    if (!signedIn) return r.fulfill(json(null));
    if (u.includes("get-session")) return r.fulfill(json({ session: { id: "s1", userId: "u1", expiresAt: now, token: "t" }, user: admin }));
    if (u.includes("/token")) return r.fulfill(json({ token: "lab.jwt" }));
    return r.fulfill(json([]));
  });
  await page.route("**/api/v1/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p === "/api/v1/notices") return route.fulfill(json({ items: notices }));
    if (p.startsWith("/api/v1/admin/notices")) return route.fulfill(json({ items: [...notices, { ...notices[1], notice_id: "n3", title: "초안: 다음 시즌 안내", published: false, published_at: null, pinned: false }] }));
    if (p.startsWith("/api/v1/leaderboards/")) return route.fulfill(json({ ...board, shard: p.split("/")[4] }));
    if (p.startsWith("/api/v1/me/")) return route.fulfill(json({ items: [], theme_mode: "system", default_player: null }));
    const base = `/api/v1/players/steam/${encodeURIComponent(fx.player.player_name)}`;
    const rest = p.replace(base, "");
    if (rest === "" ) return route.fulfill(json(fx.player));
    if (rest.startsWith("/seasons/current/ranked")) return route.fulfill(json(fx.ranked));
    if (rest.startsWith("/seasons/current")) return route.fulfill(json(fx.season));
    if (rest.startsWith("/lifetime")) return route.fulfill(json(fx.lifetime));
    if (rest.startsWith("/matches")) return route.fulfill(json(fx.matches));
    if (rest.startsWith("/refresh")) return route.fulfill(json({ platform: "steam", player_name: fx.player.player_name, status: "queued", cooldown_seconds: 120, retry_after_seconds: 0, last_updated_at: now }));
    if (rest.includes("attachments")) {
      const id = decodeURIComponent(rest.split("/")[2] ?? "");
      return route.fulfill(json(fx.attachments?.[id] ?? { platform: "steam", player_name: fx.player.player_name, weapon_item_id: id, state: "ready", pending_match_count: 0, provenance: fx.weapons.provenance, attachments: [] }));
    }
    if (rest.startsWith("/weapons")) return route.fulfill(json({ ...fx.weapons, pending_match_count: 0 }));
    return route.fulfill(json({ detail: { code: "NOT_MOCKED" } }, 404));
  });
}

const browser = await chromium.launch();
for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]]) {
  const ctx = { viewport: size, colorScheme: "dark", reducedMotion: "reduce" };
  const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  let page = await browser.newPage(ctx);
  await mock(page);
  await page.goto(`${origin}/v2`, { waitUntil: "networkidle" });
  const strip = page.getByRole("complementary", { name: "최신 공지사항" });
  check(await strip.isVisible(), `${vp} home notice strip`);
  await strip.screenshot({ path: join(out, `r12-home-notice-${vp}.png`) });
  check((await page.getByRole("contentinfo").getByRole("link", { name: "공지사항" }).count()) === 1, `${vp} footer notice link`);
  check((await overflow(page)) <= 0, `${vp} home no overflow`);

  await page.goto(`${origin}/v2/notices?id=n2`, { waitUntil: "networkidle" });
  check((await page.locator("details[open] summary").innerText()).includes("리더보드 개편"), `${vp} notices open by id`);
  await page.screenshot({ path: join(out, `r12-notices-${vp}.png`), fullPage: true });
  check((await overflow(page)) <= 0, `${vp} notices no overflow`);

  await page.goto(`${origin}/v2/leaderboards?shard=pc-as`, { waitUntil: "networkidle" });
  const regions = await page.locator("select option").allInnerTexts();
  check(!regions.some((r) => /한국·일본|일본$|오세아니아/.test(r)) && regions.length === 12, `${vp} only live regions (${regions.length})`);
  check((await page.getByRole("group", { name: "모드" }).count()) === 0, `${vp} no mode tabs`);
  check((await page.getByRole("columnheader", { name: /평균 킬/ }).count()) === 1 && (await page.getByText("0.00").count()) === 0, `${vp} average kills, no 0.00 KDA`);
  await page.screenshot({ path: join(out, `r12-leaderboard-${vp}.png`) });

  await page.goto(`${origin}/v2/players/steam/${encodeURIComponent(fx.player.player_name)}`, { waitUntil: "networkidle" });
  const mark = page.getByRole("img", { name: "Steam" }).first();
  await mark.waitFor({ timeout: 60_000 });
  check(await mark.isVisible(), `${vp} player header platform mark`);
  await page.locator('section[aria-labelledby="v2-identity-name"]').screenshot({ path: join(out, `r12-identity-${vp}.png`) });
  await page.close();

  page = await browser.newPage(ctx);
  await mock(page, { signedIn: true });
  await page.goto(`${origin}/v2/admin/notices`, { waitUntil: "networkidle" });
  check(await page.getByRole("heading", { name: "공지사항 관리" }).isVisible(), `${vp} admin editor for admin+2FA`);
  check((await page.getByText("초안", { exact: true }).count()) >= 1, `${vp} admin sees drafts`);
  await page.screenshot({ path: join(out, `r12-admin-notices-${vp}.png`), fullPage: true });
  check((await overflow(page)) <= 0, `${vp} admin no overflow`);
  await page.close();
}
await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
