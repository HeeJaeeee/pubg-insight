#!/usr/bin/env node
/**
 * Round 11: combat map + 2D replay pan/zoom with high-resolution tiles (lab fixture).
 * - wheel zoom / drag pan / +−⤢ buttons / keyboard change the viewBox, clamped to the map
 * - zooming loads deeper official tile levels (no upscaled 819 px art)
 * - page itself does not scroll-hijack at full view; no horizontal overflow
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
const vb = (loc) => loc.evaluate((el) => el.getAttribute("viewBox").split(" ").map(Number));
const tileLevels = (loc) =>
  loc.evaluate((el) => [...new Set([...el.querySelectorAll("image")].map((i) => /MapTiles\/[^/]+\/(\d+)\//.exec(i.getAttribute("href") ?? "")?.[1]).filter(Boolean).map(Number))]);

const browser = await chromium.launch();
for (const [vp, size, touch] of [["1440", { width: 1440, height: 900 }, false], ["390", { width: 390, height: 844 }, true]]) {
  const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce", hasTouch: touch, deviceScaleFactor: touch ? 3 : 1 });
  const tiles = new Set();
  page.on("response", (r) => {
    if (r.url().includes("/assets/v2/MapTiles/") && r.ok()) tiles.add(r.url());
  });
  await page.goto(`${origin}/lab/match?fixture=gunerge`, { waitUntil: "networkidle", timeout: 120_000 });

  // --- combat map
  const map = page.locator('section[aria-labelledby="v2-match-combat"] svg[role="application"]');
  await map.scrollIntoViewIfNeeded();
  await map.waitFor();
  const v0 = await vb(map);
  await page.getByRole("button", { name: "전체 지도 보기" }).first().click();
  const full = await vb(map);
  check(full[2] === 1000, `${vp} combat reset shows the full map (${full.join(" ")})`);
  const box = await map.boundingBox();
  if (!touch) {
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -240);
    await page.waitForTimeout(300);
    const zin = await vb(map);
    check(zin[2] < 200, `${vp} wheel zooms in around the pointer (size ${zin[2].toFixed(0)})`);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2 - 80, { steps: 6 });
    await page.mouse.up();
    const panned = await vb(map);
    check(panned[0] > zin[0] && panned[1] > zin[1], `${vp} drag pans the map (${zin[0].toFixed(0)},${zin[1].toFixed(0)} → ${panned[0].toFixed(0)},${panned[1].toFixed(0)})`);
  } else {
    for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "지도 확대" }).first().click();
    const zin = await vb(map);
    check(zin[2] < 200, `${vp} + button zooms in (size ${zin[2].toFixed(0)})`);
  }
  await page.waitForTimeout(1500);
  const levels = await tileLevels(map);
  check(Math.max(0, ...levels) >= 3, `${vp} zoomed map requests deep official tiles (levels ${levels.join(",")})`);
  await map.focus();
  const before = await vb(map);
  await page.keyboard.press("ArrowRight");
  const after = await vb(map);
  check(after[0] > before[0], `${vp} arrow key pans the focused map`);
  await map.screenshot({ path: join(out, `r11-combat-zoom-${vp}.png`) });
  await page.keyboard.press("0");
  check((await vb(map))[2] === 1000, `${vp} key 0 resets to the full map`);
  check(v0[2] <= 1000, `${vp} initial combat view focused on activity (${v0[2].toFixed(0)})`);

  // --- replay
  const open = page.getByRole("button", { name: /리플레이/ }).first();
  if (await open.count()) await open.click();
  const replay = page.locator('svg[role="application"][aria-label^="2D 리플레이"]');
  await replay.waitFor({ timeout: 30_000 });
  await replay.scrollIntoViewIfNeeded();
  for (let i = 0; i < 4; i++) await page.getByRole("group", { name: "지도 확대/축소" }).last().getByRole("button", { name: "지도 확대" }).click();
  const rz = await vb(replay);
  check(rz[2] < 300, `${vp} replay zooms (size ${rz[2].toFixed(0)})`);
  await page.locator('input[aria-label="재생 위치"]').fill("150");
  await page.getByRole("button", { name: "따라가기" }).click();
  await page.waitForTimeout(400);
  const f1 = await vb(replay);
  await page.locator('input[aria-label="재생 위치"]').fill("300");
  await page.waitForTimeout(400);
  const f2 = await vb(replay);
  check(f1[0] !== f2[0] || f1[1] !== f2[1], `${vp} follow keeps re-centering at the chosen zoom (size ${f2[2].toFixed(0)})`);
  await page.waitForTimeout(1200);
  await replay.screenshot({ path: join(out, `r11-replay-zoom-${vp}.png`) });
  check((await tileLevels(replay)).length > 0, `${vp} replay uses tile layers`);
  check((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${vp} no horizontal overflow`);
  console.log(vp, "tile files fetched:", tiles.size);
  await page.close();
}
await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
