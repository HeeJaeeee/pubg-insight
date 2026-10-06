#!/usr/bin/env node
/** Section screenshots of the combat map (match) and combat analytics (detail) at 1440 and 390. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const out = join(process.cwd(), "test-results", "v2-approval");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto(`${origin}/lab/match?fixture=gunerge`, { waitUntil: "networkidle", timeout: 120_000 });
  const match = page.locator('section[aria-labelledby="v2-match-combat"]');
  await match.waitFor();
  await page.waitForTimeout(800);
  await match.screenshot({ path: join(out, `combat-match-${vp}.png`) });
  await page.goto(`${origin}/lab/player?fixture=gunerge&view=detail`, { waitUntil: "networkidle", timeout: 120_000 });
  const detail = page.locator('section[aria-labelledby="v2-detail-combat"]');
  await detail.waitFor();
  await page.waitForTimeout(800);
  await detail.screenshot({ path: join(out, `combat-detail-${vp}.png`) });
  await page.locator("#loadout").screenshot({ path: join(out, `combat-weapons-${vp}.png`) });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log(vp, "overflow", overflow);
  await page.close();
}
await browser.close();
