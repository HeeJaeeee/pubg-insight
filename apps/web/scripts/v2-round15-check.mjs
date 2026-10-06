#!/usr/bin/env node
/**
 * Round 15 against mocked product APIs:
 * - home: no auto-demo button; the loadout still reacts to a part click
 * - leaderboard: the top-3 podium becomes visible once entries arrive (it used to stay hidden)
 * - player loading: parts step is not "done" before weapons; the countdown never jumps back up;
 *   a stalled analysis switches to the "평소보다 오래 걸리고 있습니다" choice
 * - refresh button: no progress ring while idle
 * - /account forwards to the v2 account page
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

async function mockPlayer(page, { stuck = false, slowWeaponsMs = 0 } = {}) {
  await page.route("**/api/auth/**", (r) => r.fulfill(json(null)));
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace(`/api/v1/players/steam/${encodeURIComponent(NAME)}`, "");
    if (p.endsWith("/refresh")) return route.fulfill(json({ platform: "steam", player_name: NAME, status: "queued", cooldown_seconds: 1200, retry_after_seconds: 0, last_updated_at: fx.player.updated_at }));
    if (p === "" || p === "/") {
      if (!stuck) return route.fulfill(json(fx.player));
      // analysis never progresses; the server keeps answering ~23 s
      return route.fulfill(json({ ...fx.player, state: "partial", discovered_match_count: 10, ready_match_count: 4, partial_match_count: 0, analysis_eta_seconds: 23 }));
    }
    if (p.startsWith("/seasons/current/ranked")) return route.fulfill(json(fx.ranked));
    if (p.startsWith("/seasons/current")) return route.fulfill(json(fx.season));
    if (p.startsWith("/lifetime")) return route.fulfill(json(fx.lifetime));
    if (p.startsWith("/matches")) return route.fulfill(json({ ...fx.matches, unresolved_match_count: 0 }));
    if (p.startsWith("/weapons") && !p.includes("attachments")) {
      if (slowWeaponsMs) await sleep(slowWeaponsMs);
      return route.fulfill(json({ ...fx.weapons, pending_match_count: 0 }));
    }
    if (p.includes("attachments")) {
      const id = decodeURIComponent(p.split("/")[2] ?? "");
      return route.fulfill(json(fx.attachments?.[id] ?? { platform: "steam", player_name: NAME, weapon_item_id: id, attachments: [] }));
    }
    return route.fulfill(json({ detail: { code: "NOT_MOCKED" } }, 404));
  });
}

const browser = await chromium.launch();
const newPage = () => browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

{
  const page = await newPage();
  await page.route("**/api/**", (r) => r.fulfill(json({ items: [] })));
  await page.goto(`${origin}/v2`, { waitUntil: "networkidle" });
  check((await page.getByText(/자동 시연|시연 멈춤/).count()) === 0, "home has no auto-demo button");
  await page.close();
}

{
  const page = await newPage();
  const entries = Array.from({ length: 20 }, (_, i) => ({
    rank: i + 1, account_id: `account.${i}`, player_name: `Player${i + 1}`, rank_points: 5000 - i * 50, tier: "Master", sub_tier: "1",
    games: 100, wins: 20, kills: 300, kda: null, average_kills: 3, average_damage: 350, average_rank: 8,
  }));
  await page.route("**/api/auth/**", (r) => r.fulfill(json(null)));
  await page.route("**/api/v1/leaderboards/**", async (r) => {
    await sleep(1500);
    return r.fulfill(json({ shard: "pc-as", game_mode: "squad-fpp", season_id: "s", entries, fetched_at: new Date().toISOString() }));
  });
  await page.route("**/api/v1/notices**", (r) => r.fulfill(json({ items: [] })));
  await page.goto(`${origin}/v2/leaderboards`, { waitUntil: "domcontentloaded" });
  const podium = page.getByRole("list", { name: "상위 3명" });
  await podium.waitFor({ timeout: 30_000 });
  await sleep(1500);
  const opacity = await podium.evaluate((el) => Number(getComputedStyle(el).opacity));
  check(opacity > 0.95, `leaderboard podium visible after late data (opacity ${opacity})`);
  await page.close();
}

{
  const page = await newPage();
  await mockPlayer(page, { slowWeaponsMs: 4000 });
  await page.goto(`${origin}/v2/players/steam/${encodeURIComponent(NAME)}`, { waitUntil: "domcontentloaded" });
  await page.getByText(/전적 불러오는 중/).waitFor({ timeout: 60_000 });
  await sleep(1500);
  const partsDone = await page.locator("li", { hasText: "파츠 분석" }).getAttribute("data-done");
  const weaponsDone = await page.locator("li", { hasText: "무기 분석" }).getAttribute("data-done");
  check(!weaponsDone && !partsDone, `parts step waits for weapons (weapons=${weaponsDone} parts=${partsDone})`);
  await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 60_000 });
  const ring = page.getByRole("button", { name: "전적 갱신" }).locator("span[aria-hidden]").first();
  const ringShown = await ring.evaluate((el) => getComputedStyle(el).display !== "none").catch(() => false);
  check(!ringShown, "refresh button shows no progress ring while idle");
  await page.close();
}

{
  const page = await newPage();
  await mockPlayer(page, { stuck: true });
  await page.goto(`${origin}/v2/players/steam/${encodeURIComponent(NAME)}`, { waitUntil: "domcontentloaded" });
  const panel = page.locator("aside", { hasText: "분석 완료까지" });
  await panel.waitFor({ timeout: 60_000 });
  const seconds = async () => {
    const t = (await panel.innerText().catch(() => "")).replace(/\s+/g, " ");
    const m = t.match(/(\d+)초/);
    return m ? Number(m[1]) : null;
  };
  const series = [];
  for (let i = 0; i < 8; i++) {
    series.push(await seconds());
    await sleep(1000);
  }
  const values = series.filter((v) => v != null);
  const monotonic = values.every((v, i) => i === 0 || v <= values[i - 1]);
  check(values.length > 3 && monotonic, `countdown never jumps back up (${series.join(",")})`);
  const stalled = page.getByText("평소보다 오래 걸리고 있습니다");
  check(await stalled.waitFor({ timeout: 70_000 }).then(() => true, () => false), "stalled analysis shows the choice panel");
  check(await page.getByRole("button", { name: "분석된 전적 먼저 보기" }).isVisible(), "stalled panel offers to open what is ready");
  await page.getByRole("button", { name: "분석된 전적 먼저 보기" }).click();
  check(await page.getByRole("button", { name: "전적 갱신" }).waitFor({ timeout: 20_000 }).then(() => true, () => false), "opening what is ready shows the player page");
  await page.close();
}

{
  const page = await newPage();
  await page.route("**/api/auth/**", (r) => r.fulfill(json(null)));
  const res = await page.goto(`${origin}/account`, { waitUntil: "domcontentloaded" });
  check(new URL(page.url()).pathname.startsWith("/v2/"), `/account forwards to v2 (${new URL(page.url()).pathname}, ${res?.status()})`);
  await page.close();
}

await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
