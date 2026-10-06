#!/usr/bin/env node
/**
 * Round 16 against mocked APIs:
 * - after "분석된 전적 먼저 보기", leaving and coming back never shows the loading gate again
 * - loadout callouts: no leader line crosses a part name / "N경기" caption (1440 and 1100 wide)
 * - member admin: stats, filters, detail panel (sessions, suspension, removal) render and send
 *   the expected requests (admin session mocked)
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

async function mockPlayer(page, { stuck }) {
  await page.route("**/api/auth/**", (r) => r.fulfill(json(null)));
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace(`/api/v1/players/steam/${encodeURIComponent(NAME)}`, "");
    if (p.endsWith("/refresh")) return route.fulfill(json({ platform: "steam", player_name: NAME, status: "queued", cooldown_seconds: 1200, retry_after_seconds: 0, last_updated_at: fx.player.updated_at }));
    if (p === "" || p === "/")
      return route.fulfill(json(stuck ? { ...fx.player, state: "partial", discovered_match_count: 10, ready_match_count: 9, partial_match_count: 0, analysis_eta_seconds: 5 } : fx.player));
    if (p.startsWith("/seasons/current/ranked")) return route.fulfill(json(fx.ranked));
    if (p.startsWith("/seasons/current")) return route.fulfill(json(fx.season));
    if (p.startsWith("/lifetime")) return route.fulfill(json(fx.lifetime));
    if (p.startsWith("/matches")) return route.fulfill(json({ ...fx.matches, unresolved_match_count: 0 }));
    if (p.startsWith("/weapons") && !p.includes("attachments")) return route.fulfill(json({ ...fx.weapons, pending_match_count: stuck ? 1 : 0 }));
    if (p.includes("attachments")) {
      const id = decodeURIComponent(p.split("/")[2] ?? "");
      return route.fulfill(json(fx.attachments?.[id] ?? { platform: "steam", player_name: NAME, weapon_item_id: id, attachments: [] }));
    }
    if (url.pathname.startsWith("/api/v1/notices")) return route.fulfill(json({ items: [] }));
    return route.fulfill(json({ detail: { code: "NOT_MOCKED" } }, 404));
  });
}

const browser = await chromium.launch();
const playerUrl = `${origin}/v2/players/steam/${encodeURIComponent(NAME)}`;

{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  await mockPlayer(page, { stuck: true });
  await page.goto(playerUrl, { waitUntil: "domcontentloaded" });
  const show = page.getByRole("button", { name: "분석된 전적 먼저 보기" });
  check(await show.waitFor({ timeout: 90_000 }).then(() => true, () => false), "stuck analysis offers to open what is ready");
  await show.click();
  await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 20_000 });
  await page.goto(`${origin}/v2/leaderboards`, { waitUntil: "domcontentloaded" });
  await page.goBack({ waitUntil: "domcontentloaded" });
  const opened = await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 20_000 }).then(() => true, () => false);
  check(opened && (await page.getByText(/전적 불러오는 중|마무리하는 중/).count()) === 0, "coming back opens the page directly (no loading gate)");
  await page.goto(`${playerUrl}?view=detail`, { waitUntil: "domcontentloaded" });
  check(await page.getByText("세부 통계").first().waitFor({ timeout: 20_000 }).then(() => true, () => false) && (await page.getByText(/마무리하는 중/).count()) === 0, "detail view after reveal opens without the gate");
  await page.close();
}

for (const width of [1440, 1100]) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
  await mockPlayer(page, { stuck: false });
  await page.goto(playerUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 60_000 });
  await page.locator("[data-chip-edge]").first().waitFor({ timeout: 20_000 });
  await page.waitForTimeout(1200);
  const hits = await page.evaluate(() => {
    const out = [];
    const svg = document.querySelector("svg polyline")?.ownerSVGElement;
    if (!svg) return ["no leaders"];
    const box = svg.getBoundingClientRect();
    const segs = [];
    for (const pl of svg.querySelectorAll("polyline")) {
      const pts = pl.getAttribute("points").trim().split(/\s+/).map((p) => p.split(",").map(Number)).map(([x, y]) => [box.left + (x / 100) * box.width, box.top + (y / 100) * box.height]);
      for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i]]);
    }
    const captions = [...document.querySelectorAll("[data-chip-edge] > span")].map((el) => el.getBoundingClientRect());
    for (const r of captions) {
      for (const [[x1, y1], [x2, y2]] of segs) {
        const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
        if (maxX >= r.left && minX <= r.right && maxY >= r.top && minY <= r.bottom) out.push(`${Math.round(r.left)},${Math.round(r.top)}`);
      }
    }
    return out;
  });
  check(hits.length === 0, `${width}: no leader line crosses a part caption (${hits.join(" ") || "none"})`);
  await page.locator("section", { hasText: "실제로 쓴 총과 파츠" }).first().screenshot({ path: `test-results/r16-loadout-${width}.png` }).catch(() => {});
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const posted = [];
  const users = [
    { id: "me", email: "admin@example.com", name: "운영자", role: "admin", twoFactorEnabled: true, emailVerified: true, banned: false, createdAt: "2026-09-20T00:00:00Z", termsVersion: "2026-10-01", ageConfirmed: true, termsAcceptedAt: "2026-09-20T00:00:00Z" },
    { id: "u2", email: "player@example.com", name: "플레이어", role: "user", twoFactorEnabled: false, emailVerified: true, banned: false, createdAt: "2026-09-25T00:00:00Z" },
    { id: "u3", email: "spam@example.com", name: "", role: "user", twoFactorEnabled: false, emailVerified: false, banned: true, banReason: "자동화된 대량 조회", banExpires: "2026-10-05T00:00:00Z", createdAt: "2026-09-26T00:00:00Z" },
  ];
  await page.route("**/api/auth/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/auth", "");
    if (path === "/get-session") return route.fulfill(json({ session: { id: "s1", userId: "me", token: "t" }, user: users[0] }));
    if (path === "/admin/list-users") {
      const f = url.searchParams.get("filterField");
      const list = f === "role" ? users.filter((u) => u.role === "admin") : f === "banned" ? users.filter((u) => u.banned) : f === "twoFactorEnabled" ? users.filter((u) => u.twoFactorEnabled) : users;
      return route.fulfill(json({ users: list, total: list.length, limit: 25, offset: 0 }));
    }
    if (path === "/admin/list-user-sessions") return route.fulfill(json({ sessions: [{ token: "tok-1", userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0", ipAddress: "203.0.113.7", createdAt: "2026-09-28T10:00:00Z", expiresAt: "2026-10-05T10:00:00Z" }] }));
    if (route.request().method() === "POST") {
      posted.push({ path, body: route.request().postDataJSON() });
      return route.fulfill(json({ success: true, status: true }));
    }
    return route.fulfill(json(null));
  });
  await page.route("**/api/v1/**", (r) => r.fulfill(json({ items: [] })));
  page.on("dialog", (d) => d.accept());
  await page.goto(`${origin}/v2/admin/users`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "회원 관리" }).waitFor({ timeout: 30_000 });
  await page.getByText("player@example.com").waitFor({ timeout: 20_000 });
  const stats = (await page.locator("dl").first().innerText()).replace(/\s+/g, " ");
  check(/전체 회원 3 관리자 1 이용 정지 1 2단계 인증 사용 1/.test(stats), `stats cards (${stats})`);
  check((await page.getByText(/이용 정지 ~/).count()) === 1, "suspended member shows the suspension badge");
  const row = page.locator("li", { hasText: "player@example.com" });
  await row.getByRole("button", { name: "관리" }).click();
  await row.getByText("Chrome (Windows)").waitFor({ timeout: 10_000 });
  check(true, "detail panel lists the member's devices");
  await row.getByLabel("사유").fill("테스트 정지");
  await row.getByRole("button", { name: "정지", exact: true }).click();
  await page.waitForTimeout(800);
  const ban = posted.find((p) => p.path === "/admin/ban-user");
  check(ban && ban.body.userId === "u2" && ban.body.banReason === "테스트 정지" && ban.body.banExpiresIn === 7 * 86400, `suspend sends reason and length (${JSON.stringify(ban?.body)})`);
  await row.getByRole("button", { name: "모든 기기 로그아웃" }).click();
  await page.waitForTimeout(800);
  check(posted.some((p) => p.path === "/admin/revoke-user-sessions" && p.body.userId === "u2"), "log out all devices");
  await row.getByPlaceholder("player@example.com").fill("player@example.com");
  await row.getByRole("button", { name: "삭제", exact: true }).click();
  await page.waitForTimeout(800);
  check(posted.some((p) => p.path === "/admin/remove-user" && p.body.userId === "u2"), "remove member after typing the email");
  const meRow = page.locator("li", { hasText: "admin@example.com" });
  await meRow.getByRole("button", { name: "관리" }).click();
  check((await meRow.getByRole("button", { name: /관리자 해제|정지|삭제/ }).count()) === 0, "own account has no role/suspend/delete actions");
  await page.getByRole("button", { name: "이용 정지", exact: true }).click();
  await page.waitForTimeout(800);
  check((await page.locator("li", { hasText: "@example.com" }).count()) === 1, "suspended filter");
  await page.screenshot({ path: "test-results/r16-admin.png", fullPage: true });
  await page.close();
}

await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
