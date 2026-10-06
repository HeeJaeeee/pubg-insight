#!/usr/bin/env node
/**
 * Round-7 checks + screenshots: per-mode form graph, recent-match theme rows (10-row box),
 * map sizing, home leaderboard/compare hub, header search, compare launcher (1440 / 1024 / 390).
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const out = join(process.cwd(), "test-results", "v2-approval");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const fail = [];
const check = (ok, msg) => {
  console.log(ok ? "PASS" : "FAIL", msg);
  if (!ok) fail.push(msg);
};
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const [vp, size] of [
  ["1440", { width: 1440, height: 900 }],
  ["1024", { width: 1024, height: 768 }],
  ["390", { width: 390, height: 844 }],
]) {
  const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });

  // --- home: nav + leaderboard + compare
  await page.goto(`${origin}/lab/home`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.waitForTimeout(600);
  const nav = page.getByRole("navigation", { name: "주요 메뉴" });
  check(await nav.getByRole("link", { name: /리더보드/ }).isVisible(), `${vp} home nav leaderboard visible`);
  check(await nav.getByRole("link", { name: /비교/ }).isVisible(), `${vp} home nav compare visible`);
  await page.screenshot({ path: join(out, `r7-home-${vp}.png`) });
  const hub = page.getByRole("region", { name: "리더보드와 플레이어 비교" });
  await hub.scrollIntoViewIfNeeded();
  check((await hub.getByRole("listitem").count()) === 5, `${vp} home leaderboard shows top 5`);
  await hub.getByRole("button", { name: "듀오 1인칭" }).click().catch(() => undefined);
  await hub.screenshot({ path: join(out, `r7-home-hub-${vp}.png`) });
  check((await overflow(page)) <= 0, `${vp} home no horizontal overflow`);
  // compare entry validation + navigation
  await hub.getByRole("button", { name: "비교하기" }).click();
  check(await hub.getByRole("alert").isVisible(), `${vp} compare needs two names`);
  await hub.getByPlaceholder("플레이어 1 닉네임").fill("chocoTaco");
  await hub.getByPlaceholder("플레이어 2 닉네임").fill("Yy37768_Gunerge");
  await hub.getByRole("button", { name: "비교하기" }).click();
  await page.waitForURL(/\/lab\/compare\?p=/, { timeout: 60_000 });
  check(page.url().includes("p=steam%3AchocoTaco") || page.url().includes("p=steam:chocoTaco"), `${vp} compare url carries players`);

  // --- player: header search + per-mode form graph
  await page.goto(`${origin}/lab/player?fixture=gunerge`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.waitForTimeout(600);
  const search = page.getByRole("search", { name: "플레이어 검색" });
  check(await search.isVisible(), `${vp} player header search visible`);
  await page.screenshot({ path: join(out, `r7-player-top-${vp}.png`) });
  check((await overflow(page)) <= 0, `${vp} player no horizontal overflow`);
  const scopes = [];
  const modes = page.getByRole("navigation", { name: "게임 모드" }).getByRole("button");
  for (let i = 0; i < (await modes.count()); i++) {
    const b = modes.nth(i);
    if (await b.isDisabled()) continue;
    await b.click();
    await page.waitForTimeout(150);
    const bars = await page.locator('section[aria-labelledby="v2-form-title"] ol li').count();
    const hidden = await page.locator('section[aria-labelledby="v2-form-title"] ol').getAttribute("hidden");
    scopes.push(`${(await b.innerText()).split("\n")[0]}=${hidden === null ? bars : 0}`);
  }
  console.log(vp, "form bars per mode", scopes.join(" · "));
  check(new Set(scopes.map((s) => s.split("=")[1])).size > 1, `${vp} form graph changes with mode card`);
  await page.locator('section[aria-labelledby="v2-form-title"]').screenshot({ path: join(out, `r7-form-${vp}.png`) });

  // Ctrl+K focuses the header field; suggestions list
  await page.keyboard.press("Control+k");
  const field = search.getByRole("textbox", { name: "PUBG 닉네임" });
  check(await field.evaluate((el) => el === document.activeElement), `${vp} Ctrl+K focuses header search`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(out, `r7-search-open-${vp}.png`), clip: { x: 0, y: 0, width: size.width, height: 360 } });
  await field.fill("chocotaco");
  await field.press("Enter");
  await page.waitForURL(/fixture=chocoTaco/, { timeout: 60_000 });
  check(true, `${vp} header search navigates without leaving to home`);

  // compare launcher
  await page.goto(`${origin}/lab/player?fixture=gunerge`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("button", { name: "비교하기" }).click();
  await page.getByPlaceholder("비교할 닉네임").fill("chocoTaco");
  await page.locator('section[aria-labelledby="v2-identity-name"]').screenshot({ path: join(out, `r7-compare-launcher-${vp}.png`) });
  await page.getByRole("button", { name: "비교", exact: true }).click();
  await page.waitForURL(/\/lab\/compare\?p=/, { timeout: 60_000 });
  check((await page.locator("main").innerText()).includes("chocoTaco"), `${vp} compare launcher opens compare with both`);

  // --- detail: recent matches (theme art, 10 rows then scroll)
  await page.goto(`${origin}/lab/player?fixture=gunerge&view=detail`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.waitForTimeout(600);
  const box = page.locator('section[aria-labelledby="v2-detail-matches"] [role="region"]');
  const info = await box.evaluate((el) => {
    const rows = [...el.querySelectorAll("tbody tr")];
    const r = el.getBoundingClientRect();
    const visible = rows.filter((row) => {
      const b = row.getBoundingClientRect();
      return b.top >= r.top - 1 && b.bottom <= r.bottom + 1;
    }).length;
    const art = el.querySelectorAll("tbody img").length;
    return { rows: rows.length, visible, art, scrollable: el.scrollHeight > el.clientHeight };
  });
  console.log(vp, "recent matches", JSON.stringify(info));
  check(info.rows <= 10 || (info.scrollable && info.visible <= 10), `${vp} recent matches show at most 10 rows then scroll`);
  check(info.art > 0, `${vp} recent match rows carry map theme art`);
  await box.screenshot({ path: join(out, `r7-matches-${vp}.png`) });

  // --- match: combat map + replay fit the viewport
  await page.goto(`${origin}/lab/match?fixture=gunerge`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.waitForTimeout(600);
  const replay = page.locator('section[aria-labelledby="v2-match-replay"]');
  if (await replay.count()) {
    await replay.getByRole("button", { name: "리플레이 보기" }).click();
    await replay.getByRole("slider").first().waitFor({ timeout: 60_000 });
    await page.waitForTimeout(800);
    const map = replay.locator("svg, canvas").first();
    if (await map.count()) {
      const b = await map.boundingBox();
      console.log(vp, "replay map", b && Math.round(b.height), "viewport", size.height);
      check(!b || b.height <= size.height - 100, `${vp} replay map fits one screen`);
    }
    await replay.screenshot({ path: join(out, `r7-replay-${vp}.png`) });
  }
  check((await overflow(page)) <= 0, `${vp} match no horizontal overflow`);
  await page.close();
}
await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
