#!/usr/bin/env node
/**
 * Detail-mode interaction check:
 *  1. match (opened from detail) → "LOADOUT →" lands in detail with the weapon table at the top;
 *  2. sorting weapons / parts, then selecting other weapons keeps scroll and both sorts.
 */
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
let failed = 0;
const check = (label, ok, info) => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label} ${info ? JSON.stringify(info) : ""}`);
};
const probe = () =>
  page.evaluate(() => {
    const block = document.getElementById("loadout");
    const heads = (id) =>
      [...(document.getElementById(id)?.closest("section")?.querySelectorAll("thead th") ?? [])]
        .filter((t) => t.getAttribute("aria-sort") !== "none")
        .map((t) => `${t.textContent?.replace(/[▲▼↕]/g, "").trim()}:${t.getAttribute("aria-sort")}`)
        .join(",");
    return {
      y: Math.round(scrollY),
      top: Math.round(block?.getBoundingClientRect().top ?? -1),
      detail: Boolean(document.getElementById("detail")),
      selected: document.querySelector('#loadout tr[aria-selected="true"] th')?.textContent?.trim(),
      weaponSort: heads("v2-detail-weapons"),
      partSort: heads("v2-detail-attachments"),
      firstKills: [...document.querySelectorAll("#loadout tbody tr")].slice(0, 3).map((r) => r.children[4]?.textContent),
    };
  });

// 1. match → LOADOUT (from detail)
await page.goto(`${origin}/lab/match?fixture=gunerge&view=detail`, { waitUntil: "networkidle", timeout: 120_000 });
await page.locator('a[href*="#loadout"]').first().click();
await page.waitForURL(/view=detail/, { timeout: 30_000 });
await page.waitForTimeout(2500);
let s = await probe();
check("match → LOADOUT lands in detail with weapon table at top", s.detail && s.top >= 60 && s.top <= 90, { url: new URL(page.url()).search, ...s });

// 2. sorts + selection
await page.locator('#loadout thead button:has-text("킬")').first().click();
await page.locator('section:has(#v2-detail-attachments) thead button:has-text("장착률")').first().click().catch(() => undefined);
s = await probe();
check("weapon sort by kills desc", s.weaponSort.startsWith("킬:descending"), s);
await page.locator("#loadout tbody tr th button").nth(2).scrollIntoViewIfNeeded();
s = await probe();
const before = s;
await page.locator("#loadout tbody tr th button").nth(2).click();
await page.waitForTimeout(1200);
s = await probe();
check("select weapon keeps scroll", Math.abs(s.y - before.y) <= 2, { before: before.y, after: s.y });
check("select weapon keeps weapon sort", s.weaponSort === before.weaponSort, s);
check("select weapon keeps part sort", s.partSort === before.partSort, s);
check("selection changed weapon", s.selected !== before.selected, { before: before.selected, after: s.selected });
await page.locator('#loadout thead button:has-text("킬")').first().click();
s = await probe();
check("second click flips to ascending", s.weaponSort.startsWith("킬:ascending"), s);
await browser.close();
process.exit(failed ? 1 : 0);
