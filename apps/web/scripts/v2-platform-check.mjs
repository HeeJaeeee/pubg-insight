#!/usr/bin/env node
/** Screenshots the platform dropdown open on Home (1440 and 390) and in the header search bar. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const out = join(process.cwd(), "test-results", "v2-approval");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto(`${origin}/lab/home`, { waitUntil: "networkidle", timeout: 120_000 });
  const combo = page.getByRole("combobox", { name: "플랫폼" }).first();
  await combo.click();
  const list = page.getByRole("listbox").first();
  await list.waitFor();
  const options = await page.getByRole("option").allInnerTexts();
  const box = await list.boundingBox();
  await page.screenshot({ path: join(out, `platform-home-${vp}.png`), clip: { x: 0, y: Math.max(0, (box?.y ?? 0) - 160), width: size.width, height: Math.min(size.height, 420) } });
  // keyboard: pick PlayStation
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  console.log(vp, "options:", options.join(" | "), "| after End+Enter:", (await combo.innerText()).trim(), "| expanded:", await combo.getAttribute("aria-expanded"));
  await page.close();
}
// inline header search (player pages): platform dropdown opens from the header bar
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
await page.goto(`${origin}/lab/player?fixture=gunerge`, { waitUntil: "networkidle", timeout: 120_000 });
const search = page.getByRole("search", { name: "플레이어 검색" });
await search.getByRole("combobox", { name: "플랫폼" }).click();
await page.getByRole("listbox").last().waitFor();
await page.screenshot({ path: join(out, "platform-header-1440.png"), clip: { x: 360, y: 0, width: 720, height: 360 } });
await page.keyboard.press("Escape");
console.log("header listbox closed after Escape:", !(await page.getByRole("listbox").last().isVisible()));
await browser.close();
