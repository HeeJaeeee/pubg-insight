#!/usr/bin/env node
/**
 * Round 14 against mocked product APIs (captured fixture data):
 * - collection status line under the player name: yellow "분석 완료." + spinner while older
 *   matches keep arriving, green "전적을 전부 불러왔습니다." when settled, red when a section fails
 * - no "갱신 대기 중" chip anywhere on the player page
 * - busy fallback (503 after backoff) and the slow-first-answer notice
 * - footer trademark attribution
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
const json = (body, status = 200, headers = {}) => ({ status, contentType: "application/json", headers, body: JSON.stringify(body) });

/** mode: "growing" (per-mode history still collecting for growMs), "settled", "failing", "busy", "slow" */
async function mock(page, { mode = "settled", growMs = 6000 } = {}) {
  const t0 = Date.now();
  await page.route("**/api/auth/**", (r) => r.fulfill(json(null)));
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace(`/api/v1/players/steam/${encodeURIComponent(NAME)}`, "");
    if (p.endsWith("/refresh")) {
      return route.fulfill(json({ platform: "steam", player_name: NAME, status: "queued", cooldown_seconds: 120, retry_after_seconds: 0, last_updated_at: fx.player.updated_at }));
    }
    if (p === "" || p === "/") {
      if (mode === "busy") return route.fulfill(json({ detail: { code: "SERVICE_BUSY" } }, 503, { "Retry-After": "1" }));
      if (mode === "slow") await sleep(9500);
      return route.fulfill(json(fx.player));
    }
    if (p.startsWith("/seasons/current/ranked")) return route.fulfill(json(fx.ranked));
    if (p.startsWith("/seasons/current")) return route.fulfill(json(fx.season));
    if (p.startsWith("/lifetime")) return route.fulfill(json(fx.lifetime));
    if (p.startsWith("/matches")) {
      const perMode = url.searchParams.has("game_mode") || url.searchParams.has("match_type");
      if (perMode && mode === "failing") return route.fulfill(json({ detail: { code: "BROKEN" } }, 500));
      if (perMode && mode === "growing") {
        const growing = Date.now() - t0 < growMs;
        return route.fulfill(json({ ...fx.matches, state: growing ? "partial" : "ready", unresolved_match_count: growing ? 6 : 0 }));
      }
      return route.fulfill(json({ ...fx.matches, unresolved_match_count: 0 }));
    }
    if (p.startsWith("/weapons") && !p.includes("attachments")) return route.fulfill(json({ ...fx.weapons, pending_match_count: 0 }));
    if (p.includes("attachments")) {
      const id = decodeURIComponent(p.split("/")[2] ?? "");
      return route.fulfill(json(fx.attachments?.[id] ?? { platform: "steam", player_name: NAME, weapon_item_id: id, attachments: [] }));
    }
    return route.fulfill(json({ detail: { code: "NOT_MOCKED" } }, 404));
  });
}

const colorOf = (loc) => loc.evaluate((el) => getComputedStyle(el).color);
const browser = await chromium.launch();
const playerUrl = `${origin}/v2/players/steam/${encodeURIComponent(NAME)}`;

for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
  await mock(page, { mode: "growing", growMs: 7000 });
  await page.goto(playerUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 60_000 });
  const status = page.locator('section[aria-labelledby="v2-identity-name"] [role="status"]').first();
  const loadingHead = page.getByText("분석 완료.", { exact: true });
  const saw = await loadingHead.waitFor({ timeout: 6000 }).then(() => true, () => false);
  check(saw, `${vp} yellow loading line while older matches arrive`);
  if (saw) {
    check(await page.getByText("과거 게임 전적은 계속 불러오는 중이며, 실시간으로 업데이트됩니다.").isVisible(), `${vp} loading explanation line`);
    check((await colorOf(loadingHead)) === "rgb(255, 217, 90)", `${vp} loading line is yellow (${await colorOf(loadingHead)})`);
    await page.locator('section[aria-labelledby="v2-identity-name"]').screenshot({ path: join(out, `r14-sync-loading-${vp}.png`) });
  }
  check((await page.getByText("갱신 대기 중").count()) === 0 && (await page.getByText("최신 전적").count()) === 0, `${vp} old freshness chip is gone`);
  const done = page.getByText("전적을 전부 불러왔습니다.");
  await done.waitFor({ timeout: 30_000 });
  check((await colorOf(done)) === "rgb(88, 196, 124)", `${vp} settled line is green (${await colorOf(done)})`);
  check((await status.innerText()).includes("전적을 전부 불러왔습니다."), `${vp} status region announces completion`);
  await page.locator('section[aria-labelledby="v2-identity-name"]').screenshot({ path: join(out, `r14-sync-done-${vp}.png`) });
  check((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${vp} no horizontal overflow`);

  // footer attribution (verbatim trademark sentence)
  const tm = page.getByText("PUBG, PLAYERUNKNOWN'S BATTLEGROUNDS and all related logos are trademarks of PUBG Corporation or its affiliates.");
  check(await tm.count() === 1, `${vp} footer carries the PUBG trademark attribution`);
  await page.locator("footer").screenshot({ path: join(out, `r14-footer-${vp}.png`) });
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
  await mock(page, { mode: "failing" });
  await page.goto(playerUrl, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 60_000 });
  const failed = page.getByText("일부 전적을 불러오지 못했습니다.");
  const shown = await failed.waitFor({ timeout: 15_000 }).then(() => true, () => false);
  check(shown, "red line when the selected mode's history fails");
  if (shown) check((await colorOf(failed)) === "rgb(239, 83, 80)", `failed line is red (${await colorOf(failed)})`);
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
  await mock(page, { mode: "busy" });
  await page.goto(playerUrl, { waitUntil: "domcontentloaded" });
  const busy = page.getByRole("heading", { name: "지금 접속자가 많습니다" });
  const ok = await busy.waitFor({ timeout: 45_000 }).then(() => true, () => false);
  check(ok, "busy fallback after the 503 backoff");
  if (ok) {
    check(await page.getByText(/잠시 뒤 자동으로 다시 불러옵니다\. \d+초 남았습니다\./).isVisible(), "busy screen counts down to an automatic retry");
    check(await page.getByRole("button", { name: "지금 다시 시도" }).isVisible(), "busy screen offers an immediate retry");
    await page.screenshot({ path: join(out, "r14-busy-1440.png") });
  }
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
  await mock(page, { mode: "slow" });
  await page.goto(playerUrl, { waitUntil: "domcontentloaded" });
  const slow = page.getByText("접속자가 많아 평소보다 오래 걸리고 있습니다.", { exact: false });
  check(await slow.waitFor({ timeout: 15_000 }).then(() => true, () => false), "slow-first-answer notice on the loading screen");
  await page.screenshot({ path: join(out, "r14-slow-1440.png") });
  await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 60_000 });
  check((await slow.count()) === 0, "slow notice disappears once the page opens");
  await page.close();
}

await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
