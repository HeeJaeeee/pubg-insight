#!/usr/bin/env node
/**
 * v2 approval screenshots: captures lab routes at 1440×900 and 390×844 (dark),
 * reduced motion (deterministic final state), full page.
 * Usage: node scripts/v2-screens.mjs [origin] [outDir]
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const out = process.argv[3] ?? join(process.cwd(), "test-results", "v2-approval");
mkdirSync(out, { recursive: true });

const ROUTES = [
  ["home", "/lab/home"],
  ["player-chocotaco", "/lab/player?fixture=chocoTaco"],
  ["player-gunerge", "/lab/player?fixture=gunerge"],
  ["player-longname", "/lab/player?fixture=chocoTaco&name=AVeryLongPlayerNickname_2026"],
  ["player-detail", "/lab/player?fixture=gunerge&view=detail"],
  ["match", "/lab/match?fixture=chocoTaco"],
  ["foundation", "/lab/foundation"],
  ["assets", "/lab/assets"],
];
const VIEWPORTS = [
  ["1440", { width: 1440, height: 900 }],
  ["390", { width: 390, height: 844 }],
];
const only = process.env.V2_ONLY?.split(",");

const browser = await chromium.launch();
try {
  for (const [vpName, viewport] of VIEWPORTS) {
    const context = await browser.newContext({ viewport, colorScheme: "dark", reducedMotion: "reduce", deviceScaleFactor: 1 });
    const page = await context.newPage();
    for (const [name, route] of ROUTES) {
      if (only && !only.includes(name)) continue;
      await page.goto(origin + route, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
      await page.evaluate(async () => {
        await document.fonts.ready;
        // force-decode below-the-fold images so the full-page capture is complete
        window.scrollTo(0, document.body.scrollHeight);
        await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(500);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) {
        const culprits = await page.evaluate(() =>
          [...document.querySelectorAll("body *")]
            .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
            .filter((el) => {
              for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
                if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(a).overflowX)) return false;
              }
              return true;
            })
            .slice(0, 4)
            .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} → ${Math.round(el.getBoundingClientRect().right)}`),
        );
        console.log("   overflow from:", culprits.join(" | "));
      }
      const file = join(out, `${name}-${vpName}.png`);
      await page.screenshot({ path: file, fullPage: true });
      console.log(`${file}${overflow > 1 ? `  ⚠ horizontal overflow ${overflow}px` : ""}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
