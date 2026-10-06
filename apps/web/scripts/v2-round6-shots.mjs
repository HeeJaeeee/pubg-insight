#!/usr/bin/env node
/** Round-6 screenshots: login buttons, mastery, leaderboard, compare, 2D replay (1440 + 390). */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const out = join(process.cwd(), "test-results", "v2-approval");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const shots = [
  ["login", "/login", "main"],
  ["mastery", "/lab/player?fixture=gunerge&view=detail", 'section[aria-labelledby="v2-detail-mastery"]'],
  ["leaderboard", "/lab/leaderboard", "main"],
  ["compare", "/lab/compare", "main"],
];
for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
  for (const [name, path, sel] of shots) {
    await page.goto(`${origin}${path}`, { waitUntil: "networkidle", timeout: 120_000 });
    await page.waitForTimeout(700);
    const el = page.locator(sel).first();
    await el.waitFor({ timeout: 60_000 });
    await el.screenshot({ path: join(out, `r6-${name}-${vp}.png`) });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log(name, vp, "overflow", overflow);
  }
  // replay: open, scrub to mid-match
  await page.goto(`${origin}/lab/match?fixture=gunerge`, { waitUntil: "networkidle", timeout: 120_000 });
  const section = page.locator('section[aria-labelledby="v2-match-replay"]');
  await section.getByRole("button", { name: "리플레이 보기" }).click();
  const scrub = section.getByRole("slider", { name: "재생 위치" });
  await scrub.waitFor();
  await scrub.fill("900");
  await page.waitForTimeout(400);
  await section.screenshot({ path: join(out, `r6-replay-${vp}.png`) });
  console.log("replay", vp, await scrub.getAttribute("aria-valuetext"));
  await page.close();
}
await browser.close();
