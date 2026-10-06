#!/usr/bin/env node
/**
 * First-load gate + "전적 갱신" against mocked product APIs (captured fixture data, delayed).
 * - the page shows the loading screen (never a half page) until every core section answered
 * - the refresh button queues once, then counts down; a second tab sees the server cooldown
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const out = join(process.cwd(), "test-results", "v2-approval");
mkdirSync(out, { recursive: true });
const fx = JSON.parse(readFileSync("src/v2/lab/fixtures/steam-Yy37768_Gunerge.json", "utf8"));
const NAME = fx.player.player_name;
const fail = [];
const check = (ok, msg) => {
  console.log(ok ? "PASS" : "FAIL", msg);
  if (!ok) fail.push(msg);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let refreshUntil = 0;
async function mock(page, { slowWeaponsMs = 0, analysisMs = 0 } = {}) {
  // analysisMs: a first-time player whose 8 matches finish server-side one per analysisMs/8
  const t0 = Date.now();
  const TOTAL = 8;
  const analysed = () => (analysisMs ? Math.min(TOTAL, Math.floor(((Date.now() - t0) / analysisMs) * TOTAL)) : TOTAL);
  const json = (body, status = 200, headers = {}) => ({ status, contentType: "application/json", headers, body: JSON.stringify(body) });
  await page.route("**/api/auth/**", (r) => r.fulfill(json(null)));
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace(`/api/v1/players/steam/${encodeURIComponent(NAME)}`, "");
    const method = route.request().method();
    if (p.endsWith("/refresh")) {
      const left = Math.max(0, Math.ceil((refreshUntil - Date.now()) / 1000));
      const body = (status) => ({ platform: "steam", player_name: NAME, status, cooldown_seconds: 120, retry_after_seconds: left, last_updated_at: fx.player.updated_at });
      if (method === "POST") {
        if (left > 0) return route.fulfill(json(body("cooldown"), 429, { "Retry-After": String(left) }));
        refreshUntil = Date.now() + 120_000;
        return route.fulfill(json({ ...body("queued"), retry_after_seconds: 120 }));
      }
      return route.fulfill(json(body(left ? "cooldown" : "queued")));
    }
    if (p === "" || p === "/") {
      if (!analysisMs) return route.fulfill(json(fx.player));
      const ready = analysed();
      return route.fulfill(json({ ...fx.player, state: ready === TOTAL ? "ready" : ready ? "partial" : "pending", discovered_match_count: TOTAL, ready_match_count: ready, partial_match_count: 0, analysis_eta_seconds: ready === TOTAL ? null : Math.ceil(((TOTAL - ready) * analysisMs) / TOTAL / 1000) + 65 }));
    }
    if (p.startsWith("/seasons/current/ranked")) return route.fulfill(json(fx.ranked));
    if (p.startsWith("/seasons/current")) return route.fulfill(json(fx.season));
    if (p.startsWith("/lifetime")) return route.fulfill(json(fx.lifetime));
    if (p.startsWith("/matches")) return route.fulfill(json(fx.matches));
    if (p.startsWith("/weapons") && !p.includes("attachments")) {
      if (slowWeaponsMs) await sleep(slowWeaponsMs);
      const pending = TOTAL - analysed();
      return route.fulfill(json({ ...fx.weapons, state: pending ? "partial" : "ready", pending_match_count: pending }));
    }
    if (p.includes("attachments")) {
      const id = decodeURIComponent(p.split("/")[2] ?? "");
      return route.fulfill(json(fx.attachments?.[id] ?? { platform: "steam", player_name: NAME, weapon_item_id: id, attachments: [] }));
    }
    return route.fulfill(json({ detail: { code: "NOT_MOCKED" } }, 404));
  });
}

const browser = await chromium.launch();
{
  // no half-counted first page: loading (with ETA) until the server finished every match
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
  await mock(page, { analysisMs: 12_000 });
  const openedAt = Date.now();
  await page.goto(`${origin}/v2/players/steam/${encodeURIComponent(NAME)}`, { waitUntil: "domcontentloaded" });
  await page.getByText(/경기 분석 \d+\/8/).waitFor({ timeout: 60_000 });
  const panel = page.locator("aside", { hasText: "분석 완료까지" });
  await panel.waitFor({ timeout: 20_000 });
  const first = await panel.innerText();
  await sleep(2200);
  const second = await panel.innerText();
  // mock ETA includes a 65 s request-slot wait: minutes shown, and the countdown moves
  check(/분석 완료까지\s*1분 \d+초 남았습니다/.test(first) && first !== second, `ETA panel counts down (${first.replace(/\s+/g, " ")} -> ${second.replace(/\s+/g, " ")})`);
  check((await page.getByRole("button", { name: "전적 갱신" }).count()) === 0, "page stays closed while matches are still being analysed");
  await page.screenshot({ path: join(out, "r11-loading-eta-1440.png") });
  await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 60_000 });
  const waited = Date.now() - openedAt;
  check(waited >= 10_000, `page opens only after the 12 s analysis completed (${(waited / 1000).toFixed(1)} s)`);
  await page.close();
}
for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]]) {
  refreshUntil = 0;
  const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
  await mock(page, { slowWeaponsMs: 3000 });
  await page.goto(`${origin}/v2/players/steam/${encodeURIComponent(NAME)}`, { waitUntil: "domcontentloaded" });
  await page.getByText(/전적 불러오는 중/).waitFor({ timeout: 60_000 });
  await sleep(1200);
  check(await page.getByRole("progressbar", { name: "전적 불러오기 진행률" }).isVisible(), `${vp} loading screen while weapons are pending`);
  check((await page.getByRole("navigation", { name: "게임 모드" }).count()) === 0, `${vp} no half-rendered profile during loading`);
  await page.screenshot({ path: join(out, `r10-loading-${vp}.png`) });

  await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 60_000 });
  check((await page.getByText(/전적 불러오는 중/).count()) === 0, `${vp} full page after every core section answered`);
  await page.getByRole("button", { name: "전적 갱신" }).click();
  await page.getByRole("button", { name: /갱신 중|초 후 갱신 가능/ }).waitFor({ timeout: 10_000 });
  check(await page.getByText("최신 전적을 불러오는 중입니다.").isVisible(), `${vp} refresh queued message`);
  check(await page.getByRole("button", { name: /갱신 중|초 후 갱신 가능/ }).isDisabled(), `${vp} button disabled after refresh`);
  await page.locator('section[aria-labelledby="v2-identity-name"]').screenshot({ path: join(out, `r10-refresh-${vp}.png`) });

  // another visitor: server cooldown already running → countdown, no second request accepted
  const other = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
  await mock(other);
  await other.goto(`${origin}/v2/players/steam/${encodeURIComponent(NAME)}`, { waitUntil: "networkidle" });
  const countdown = other.getByRole("button", { name: /초 후 갱신 가능/ });
  await countdown.waitFor({ timeout: 30_000 });
  check(await countdown.isDisabled(), `${vp} second visitor sees the shared cooldown (${await countdown.innerText()})`);
  check((await other.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${vp} no overflow`);
  await other.close();
  await page.close();
}
await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
