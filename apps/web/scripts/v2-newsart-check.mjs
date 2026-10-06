#!/usr/bin/env node
/** Screenshots the registry-resolved round-3 item art section on /lab/assets and checks every image loads. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const out = join(process.cwd(), "test-results", "v2-approval");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
await page.goto(`${origin}/lab/assets`, { waitUntil: "domcontentloaded", timeout: 120_000 });
const section = page.locator('[data-lab="news-art"]');
await section.waitFor({ timeout: 60_000 });
await page.waitForFunction(() => [...document.querySelectorAll('[data-lab="news-art"] img')].every((i) => i.complete), null, { timeout: 60_000 });
const report = await section.locator("li").evaluateAll((lis) =>
  lis.map((li) => {
    const img = li.querySelector("img");
    return { text: li.innerText.replace(/\s+/g, " "), src: img?.getAttribute("src") ?? null, loaded: Boolean(img && img.naturalWidth > 0) };
  }),
);
console.log(JSON.stringify(report, null, 2));
await section.screenshot({ path: join(out, "newsart-1440.png") });
await browser.close();
if (report.some((r) => !r.loaded)) process.exit(1);
