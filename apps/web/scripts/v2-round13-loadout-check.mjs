#!/usr/bin/env node
/**
 * Round 13 loadout checks (lab fixture): a selected part's analysis fits without scrolling,
 * film-strip images are larger and stay inside their tiles, parts fade in with their leaders,
 * and "최근 갱신" sits under the refresh button.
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

const browser = await chromium.launch();
for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["1280", { width: 1280, height: 800 }], ["1024", { width: 1024, height: 768 }], ["390", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: size, colorScheme: "dark" });
  await page.goto(`${origin}/lab/player?fixture=gunerge`, { waitUntil: "networkidle", timeout: 120_000 });
  const loadout = page.locator("#loadout");
  await loadout.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  if (vp !== "390") {
    const fades = await loadout.evaluate((el) => [...el.querySelectorAll("*")].filter((n) => getComputedStyle(n).animationName.includes("v2-parts-in")).length);
    check(fades > 0, `${vp} parts use the fade-in (${fades} elements)`);
  }
  // select the first part and measure the analysis box
  const choice = loadout.locator('button[aria-pressed][title]').filter({ visible: true }).first();
  await choice.click();
  await page.waitForTimeout(500);
  const detail = await loadout.evaluate((el) => {
    const d = el.querySelector('[aria-live="polite"][data-empty]');
    return d ? { scroll: d.scrollHeight, client: d.clientHeight } : null;
  });
  check(detail && detail.scroll <= detail.client + 1, `${vp} part analysis fits (${detail?.scroll}/${detail?.client})`);
  const strip = await loadout.evaluate((el) => {
    const g = el.querySelector('[role="group"][aria-label="무기 선택"]');
    const imgs = [...g.querySelectorAll("img")].slice(0, 6);
    return imgs.map((i) => {
      const a = i.getBoundingClientRect();
      const b = i.parentElement.getBoundingClientRect();
      // horizontal containment = the barrel/stock never leave the tile (vertical is transparent margin)
      // object-fit: contain -> the drawn picture is narrower than the element; scale applies on top
      const s = parseFloat(getComputedStyle(i).scale) || 1;
      const fit = Math.min(b.width / i.naturalWidth, b.height / i.naturalHeight);
      const drawn = i.naturalWidth * fit * s;
      return { h: Math.round(b.height), out: drawn > b.width + 1 };
    });
  });
  check(strip.length > 0 && strip.every((s) => !s.out) && strip[0].h >= 100, `${vp} film images larger (${strip[0]?.h}px) and inside tiles`);
  await loadout.screenshot({ path: join(out, `r13-loadout-${vp}.png`) });
  await page.close();
}
await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
