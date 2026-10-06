// Dev-only: exercises Loadout interactions with motion ENABLED and checks layout/motion invariants.
import { chromium } from "@playwright/test";
const origin = process.argv[2] ?? "http://localhost:3107";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

const results = [];
for (const fixture of ["gunerge", "chocoTaco"]) {
  await page.goto(`${origin}/lab/player?fixture=${fixture}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const loadout = page.locator("#loadout");
  await loadout.scrollIntoViewIfNeeded();
  const films = page.getByRole("group", { name: "무기 선택" }).getByRole("button");
  const count = await films.count();
  const geometry = async () =>
    page.evaluate(() => {
      const bench = document.querySelector("#loadout [data-compact]");
      const strip = document.querySelector('#loadout [role="group"]');
      const b = bench.getBoundingClientRect();
      const s = strip.getBoundingClientRect();
      return { gap: Math.round(s.top - b.bottom), benchH: Math.round(b.height) };
    });
  const base = await geometry();
  for (let i = 1; i < count; i++) {
    await films.nth(i).scrollIntoViewIfNeeded();
    await films.nth(i).click();
    // mid-flight: the flyer must be the top-most element at its own centre
    await page.waitForTimeout(150);
    const flight = await page.evaluate(() => {
      const f = [...document.body.children].find((el) => el.tagName === "IMG" && el.style.position === "fixed");
      if (!f) return "no-flyer";
      const r = f.getBoundingClientRect();
      f.style.pointerEvents = "auto"; // elementFromPoint skips pointer-events:none
      const pts = [[0.5, 0.5], [0.25, 0.4], [0.75, 0.6]].map(([x, y]) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y));
      f.style.pointerEvents = "none";
      const bad = pts.find((p) => p !== f);
      return bad ? `covered-by:${bad?.className}` : "on-top";
    });
    await page.waitForTimeout(900);
    const g = await geometry();
    const name = (await loadout.locator('[aria-live="polite"]').first().textContent())?.trim();
    const chips = await loadout.locator('[data-edge]').count();
    const bay = await loadout.locator('[aria-label="장착 위치를 표시할 수 없는 파츠"] button').count();
    results.push({ fixture, name, flight, gap: g.gap, benchH: g.benchH, stable: g.gap === base.gap && g.benchH === base.benchH, chips, bay });
  }
  if (fixture === "gunerge") {
    await films.nth(1).click();
    await page.waitForTimeout(900);
    await loadout.locator("button[aria-pressed=false]:has(img)").first().click();
    await page.waitForTimeout(500);
    await loadout.screenshot({ path: "test-results/v2-approval/loadout-interaction-1440.png" });
  }
}
console.table(results);
console.log("errors:", errors.length ? errors : "none");
await browser.close();
