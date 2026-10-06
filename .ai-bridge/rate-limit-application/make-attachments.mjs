// Builds the rate-limit application attachments: one analytics summary image (from the
// aggregated Apache logs, no personal data) and screenshots of the live site.
// Run from apps/web (for @playwright/test): node ../../.ai-bridge/rate-limit-application/make-attachments.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const out = dirname(fileURLToPath(import.meta.url));
mkdirSync(out, { recursive: true });

// Aggregates from /var/log/apache2/other_vhosts_access.log* (2026-09-19 .. 2026-09-29 KST).
// "Browsers" = distinct IP+User-Agent pairs that loaded the app's JavaScript (bots, scripts,
// headless browsers, the operator and the server itself excluded).
const days = ["09-19", "09-20", "09-21", "09-22", "09-23", "09-24", "09-25", "09-26", "09-27", "09-28"];
const browsers = [5, 63, 59, 41, 25, 20, 14, 15, 3, 44];
const players = [0, 0, 1, 4, 0, 0, 0, 0, 0, 6];

// Chart drawn in a 520x200 viewBox: 22 px headroom for value labels, 24 px for day labels.
function bars(values, color, max, w = 520, top = 22, h = 150) {
  const bw = w / values.length;
  const body = values
    .map((v, i) => {
      const bh = max ? (v / max) * h : 0;
      const y = top + h - bh;
      return `<g><rect x="${i * bw + 5}" y="${y}" width="${bw - 10}" height="${bh}" rx="3" fill="${color}"/>
        <text x="${i * bw + bw / 2}" y="${y - 6}" text-anchor="middle" class="v">${v}</text>
        <text x="${i * bw + bw / 2}" y="${top + h + 18}" text-anchor="middle" class="d">${days[i]}</text></g>`;
    })
    .join("");
  return `<svg viewBox="0 0 ${w} ${top + h + 26}" width="100%" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
}

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
body{margin:0;background:#0d1013;color:#e9ecef;font-family:Segoe UI,Arial,sans-serif}
.w{width:1200px;padding:40px 48px;box-sizing:border-box}
h1{margin:0 0 4px;font-size:30px} .sub{color:#9aa3ab;margin:0 0 28px;font-size:15px}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:28px}
.k{background:#161b20;border-radius:10px;padding:18px 20px} .k b{display:block;font-size:34px;color:#f2c230}
.k span{color:#b9c0c7;font-size:14px}
.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px}
.card{min-width:0;box-sizing:border-box}
.card{background:#161b20;border-radius:10px;padding:20px 22px}
.card h2{margin:0 0 14px;font-size:17px;font-weight:600}
svg text.v{fill:#e9ecef;font-size:12px} svg text.d{fill:#7d868f;font-size:11px}
table{width:100%;border-collapse:collapse;font-size:14px} td{padding:7px 0;border-bottom:1px solid #232a31} td:last-child{text-align:right;color:#f2c230;font-weight:600}
.note{color:#7d868f;font-size:12.5px;line-height:1.6;margin-top:22px}
</style></head><body><div class="w">
<h1>PUBG Insight — traffic and PUBG API usage</h1>
<p class="sub">https://pubginsight.com · 2026-09-19 to 2026-09-29 (KST) · not promoted yet · source: web server access logs (aggregated)</p>
<div class="grid">
 <div class="k"><b>268</b><span>distinct browsers in 10 days</span></div>
 <div class="k"><b>8</b><span>distinct PUBG players looked up by visitors</span></div>
 <div class="k"><b>3</b><span>peak distinct players looked up in one minute</span></div>
 <div class="k"><b>5.7</b><span>avg rate-limited requests per player lookup</span></div>
</div>
<div class="row">
 <div class="card"><h2>Distinct browsers per day</h2>${bars(browsers, "#4d8dff", 63)}</div>
 <div class="card"><h2>Distinct players looked up per day</h2>${bars(players, "#f2c230", 6)}</div>
</div>
<div class="row" style="margin-top:24px">
 <div class="card"><h2>Rate-limited cost per action</h2><table>
  <tr><td>First lookup of a player (profile, season, ranked, lifetime)</td><td>4</td></tr>
  <tr><td>Detail view (weapon + survival mastery)</td><td>+2</td></tr>
  <tr><td>Player-initiated refresh (2-min cooldown per player)</td><td>≤ 6</td></tr>
  <tr><td>Leaderboard (30-min snapshot per region/mode)</td><td>1</td></tr>
  <tr><td>Match pages, telemetry analysis, 2D replay</td><td>0</td></tr></table></div>
 <div class="card"><h2>Current key vs. projected demand (evening peak, KST)</h2><table>
  <tr><td>Current limit → new players servable per minute</td><td>10 RPM → ≈ 1.8</td></tr>
  <tr><td>Observed peak minute (unpromoted)</td><td>3 players</td></tr>
  <tr><td>Launch, 10,000 visitors/day: players per minute (avg / burst)</td><td>47 / 116</td></tr>
  <tr><td>Launch: rate-limited requests per minute (avg / burst)</td><td>265 / 660</td></tr>
  <tr><td>Growth, 30,000 visitors/day: players per minute (avg / burst)</td><td>139 / 349</td></tr>
  <tr><td>Growth: rate-limited requests per minute (avg / burst)</td><td>795 / 1,990</td></tr></table></div>
</div>
<div class="card" style="margin-top:24px"><h2>Projection model</h2><table>
  <tr><td>Sessions per visitor per day</td><td>1.3</td></tr>
  <tr><td>Distinct players looked up per session (self + squad mates)</td><td>3.0</td></tr>
  <tr><td>Share not already fresh in our cache (15-min player / 30-min summary refresh)</td><td>65%</td></tr>
  <tr><td>Rate-limited requests per lookup (4 base + 40% detail view × 2 + 15% manual refresh × 6)</td><td>5.7</td></tr>
  <tr><td>Share of daily traffic in the evening peak hour</td><td>11%</td></tr>
  <tr><td>Busiest-minute factor over the peak-hour average (community posts, squads)</td><td>× 2.5</td></tr></table>
</div>
<p class="note">Browsers = distinct IP + user-agent pairs that loaded the application's JavaScript. Crawlers, scripted clients, headless browsers, the operator and the server itself are excluded. Players = distinct platform + nickname pairs requested through the application's player API. /matches and telemetry calls are not rate limited and are downloaded once and stored.</p>
</div></body></html>`;
writeFileSync(join(out, "analytics.html"), html);

const browser = await chromium.launch();
const shot = async (name, url, viewport, wait) => {
  const page = await browser.newPage({ viewport, colorScheme: "dark", deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 });
  if (wait) await wait(page);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(out, name) });
  await page.close();
  console.log("saved", name);
};
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  await page.goto("file:///" + join(out, "analytics.html").replace(/\\/g, "/"));
  await page.screenshot({ path: join(out, "01-analytics.png"), fullPage: true });
  await page.close();
  console.log("saved 01-analytics.png");
}
const player = "https://pubginsight.com/v2/players/steam/kwonyeoungeun";
const ready = (p) => p.getByRole("button", { name: /전적 갱신|초 후 갱신 가능|갱신 중/ }).waitFor({ timeout: 120_000 });
await shot("02-home.png", "https://pubginsight.com/v2", { width: 1440, height: 900 });
await shot("03-player-profile.png", player, { width: 1440, height: 900 }, ready);
await shot("04-player-detail.png", `${player}?view=detail`, { width: 1440, height: 900 }, ready);
await shot("05-leaderboard.png", "https://pubginsight.com/v2/leaderboards", { width: 1440, height: 900 });
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  await page.goto(player, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await ready(page);
  const href = await page.locator('a[href*="/matches/"]').first().getAttribute("href");
  await page.close();
  if (href) await shot("06-match-analysis.png", new URL(href, "https://pubginsight.com").toString(), { width: 1440, height: 900 });
}
await shot("07-mobile-profile.png", player, { width: 390, height: 844 }, ready);
await browser.close();
