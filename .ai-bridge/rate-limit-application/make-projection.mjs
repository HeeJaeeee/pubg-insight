// Projected-usage analytics image for the rate-limit application (model, not measured traffic).
// Run from apps/web via a temporary copy in apps/web/scripts (needs @playwright/test).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const out = "E:/Dev/PUBG Insight-v2/.ai-bridge/rate-limit-application";

// ---- model inputs (same as the written answers) ----
const SESSIONS = 1.3, PLAYERS_PER_SESSION = 3.0, UNCACHED = 0.65, REQ_PER_LOOKUP = 5.7, BURST = 2.5, SESSION_MIN = 8;
const LOOKUPS_PER_VISITOR = SESSIONS * PLAYERS_PER_SESSION * UNCACHED; // 2.535
const LIMIT = 10;
// 12-month visitor ramp after promotion (launch 10k/day -> 30k/day)
const months = [10000, 12000, 14500, 17000, 19500, 22000, 24000, 26000, 27500, 28500, 29500, 30000];
// share of daily traffic per KST hour (evening peak 21:00 = 11%)
const rawHours = [6, 3.5, 2, 1, 0.6, 0.5, 0.6, 1, 1.5, 2, 2.5, 3, 3.5, 3.5, 3.5, 3.8, 4.2, 4.8, 5.8, 7.5, 9.5, 11, 10.2, 8.5];
const sum = rawHours.reduce((a, b) => a + b, 0);
const hours = rawHours.map((h) => h / sum);
const PEAK = Math.max(...hours);

const perMin = (dau, share) => (dau * LOOKUPS_PER_VISITOR * share) / 60;
const fmt = (n) => Math.round(n).toLocaleString("en-US");

// ---- tiny SVG chart helpers ----
const W = 1044, H = 230, L = 58, R = 16, T = 18, B = 34;
const pw = W - L - R, ph = H - T - B;
function axis(max, ticks, unit = "") {
  let s = "";
  for (let i = 0; i <= ticks; i++) {
    const v = (max / ticks) * i, y = T + ph - (v / max) * ph;
    s += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="g"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" class="a">${fmt(v)}${unit}</text>`;
  }
  return s;
}
function line(values, max, color, dash = "") {
  const step = pw / (values.length - 1);
  const pts = values.map((v, i) => `${L + i * step},${T + ph - (v / max) * ph}`).join(" ");
  const dots = values.map((v, i) => `<circle cx="${L + i * step}" cy="${T + ph - (v / max) * ph}" r="3.5" fill="${color}"/>`).join("");
  return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="3" ${dash ? `stroke-dasharray="${dash}"` : ""}/>${dots}`;
}
function labelsX(labels) {
  const step = pw / (labels.length - 1);
  return labels.map((l, i) => `<text x="${L + i * step}" y="${H - 10}" text-anchor="middle" class="a">${l}</text>`).join("");
}
function barsGrouped(series, labels, max) {
  const n = labels.length, gw = pw / n, bw = (gw - 10) / series.length;
  let s = "";
  labels.forEach((lab, i) => {
    series.forEach((se, j) => {
      const v = se.values[i], bh = (v / max) * ph, x = L + i * gw + 5 + j * bw, y = T + ph - bh;
      s += `<rect x="${x}" y="${y}" width="${bw - 3}" height="${bh}" rx="2" fill="${se.color}"/>`;
    });
    s += `<text x="${L + i * gw + gw / 2}" y="${H - 10}" text-anchor="middle" class="a">${lab}</text>`;
  });
  return s;
}
const svg = (inner) => `<svg viewBox="0 0 ${W} ${H}" width="100%">${inner}</svg>`;
const legend = (items) => `<div class="lg">${items.map(([c, t, d]) => `<span><i style="background:${c};${d ? "background:none;border-top:3px dashed " + c + ";height:0" : ""}"></i>${t}</span>`).join("")}</div>`;

// chart 1: visitors per day over 12 months
const c1max = 32000;
const chart1 = svg(axis(c1max, 4) + barsGrouped([{ values: months, color: "#4d8dff" }], months.map((_, i) => `M${i + 1}`), c1max) +
  months.map((v, i) => { const gw = pw / 12; return `<text x="${L + i * gw + gw / 2}" y="${T + ph - (v / c1max) * ph - 6}" text-anchor="middle" class="v">${(v / 1000).toFixed(1)}k</text>`; }).join(""));

// chart 2: distinct players looked up per minute across a day (launch vs growth)
const h1 = hours.map((s) => perMin(months[0], s)), h2 = hours.map((s) => perMin(months[11], s));
const c2max = 160;
const chart2 = svg(axis(c2max, 4) + line(h2, c2max, "#f2c230") + line(h1, c2max, "#4d8dff") + labelsX(hours.map((_, i) => (i % 3 === 0 ? `${String(i).padStart(2, "0")}:00` : ""))));

// chart 3: rate-limited requests per minute at the evening peak, per month (avg and busiest minute)
const avgRpm = months.map((d) => perMin(d, PEAK) * REQ_PER_LOOKUP);
const burstRpm = avgRpm.map((v) => v * BURST);
const c3max = 2200;
const limitY = T + ph - (LIMIT / c3max) * ph;
const chart3 = svg(axis(c3max, 4) + line(burstRpm, c3max, "#ef5350", "7 5") + line(avgRpm, c3max, "#f2c230") +
  `<line x1="${L}" x2="${W - R}" y1="${limitY}" y2="${limitY}" stroke="#58c47c" stroke-width="2.5"/><text x="${W - R - 4}" y="${limitY - 7}" text-anchor="end" class="lim">current key: 10 RPM</text>` +
  labelsX(months.map((_, i) => `M${i + 1}`)));

const l = perMin(months[0], PEAK), g = perMin(months[11], PEAK);
const active = (d) => (d * SESSIONS * PEAK * SESSION_MIN) / 60;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
body{margin:0;background:#0d1013;color:#e9ecef;font-family:Segoe UI,Arial,sans-serif}
.w{width:1200px;padding:40px 48px;box-sizing:border-box}
h1{margin:0 0 4px;font-size:30px}.sub{color:#9aa3ab;margin:0 0 26px;font-size:15px}
.tag{display:inline-block;background:#2a2410;color:#f2c230;border-radius:4px;padding:2px 8px;font-size:12px;font-weight:700;margin-left:8px;vertical-align:middle}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-bottom:24px}
.k{background:#161b20;border-radius:10px;padding:18px 20px}.k b{display:block;font-size:32px;color:#f2c230}.k span{color:#b9c0c7;font-size:14px;line-height:1.4}
.card{background:#161b20;border-radius:10px;padding:20px 22px 14px;margin-bottom:24px}
.card h2{margin:0 0 4px;font-size:17px;font-weight:600}.card p{margin:0 0 10px;color:#9aa3ab;font-size:13px}
svg text.a{fill:#7d868f;font-size:12px}svg text.v{fill:#c9ced4;font-size:11.5px}svg line.g{stroke:#232a31}svg text.lim{fill:#58c47c;font-size:13px;font-weight:700}
.lg{display:flex;gap:22px;font-size:13px;color:#b9c0c7;margin-top:6px}.lg i{display:inline-block;width:16px;height:10px;border-radius:2px;margin-right:7px;vertical-align:middle}
.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px}
table{width:100%;border-collapse:collapse;font-size:13.5px}td{padding:7px 0;border-bottom:1px solid #232a31}td:last-child{text-align:right;color:#f2c230;font-weight:600;white-space:nowrap;padding-left:12px}
th{text-align:right;color:#9aa3ab;font-weight:600;font-size:12.5px;padding:0 0 6px}th:first-child{text-align:left}
td.n{text-align:right;color:#e9ecef;font-weight:600;padding-left:12px}
.note{color:#7d868f;font-size:12.5px;line-height:1.6;margin-top:4px}
</style></head><body><div class="w">
<h1>PUBG Insight — projected usage after launch<span class="tag">PROJECTION</span></h1>
<p class="sub">https://pubginsight.com · 12 months after promotion in Korean PUBG communities · evening peak = 21:00–22:00 KST · model inputs listed below</p>
<div class="grid">
 <div class="k"><b>10k → 30k</b><span>visitors per day, launch → month 12</span></div>
 <div class="k"><b>${fmt(l)} → ${fmt(g)}</b><span>distinct players looked up per minute at the evening peak</span></div>
 <div class="k"><b>${fmt(avgRpm[0])} → ${fmt(avgRpm[11])}</b><span>rate-limited requests per minute at the evening peak</span></div>
 <div class="k"><b>${fmt(burstRpm[11])}</b><span>requests per minute in the busiest minutes at month 12</span></div>
</div>
<div class="card"><h2>Visitors per day</h2><p>Ramp after launch promotion; returning users grow as squads share profiles and match analyses.</p>${chart1}</div>
<div class="card"><h2>Distinct players looked up per minute, by hour of day (KST)</h2><p>Typical day. Evening play time drives the peak; the curve follows the daily traffic share per hour.</p>${chart2}
${legend([["#4d8dff", "Launch (10,000 visitors/day)"], ["#f2c230", "Month 12 (30,000 visitors/day)"]])}</div>
<div class="card"><h2>Rate-limited requests per minute at the evening peak</h2><p>Average over the peak hour and in the busiest minutes (× ${BURST}), compared with the current key.</p>${chart3}
${legend([["#f2c230", "Peak-hour average"], ["#ef5350", "Busiest minutes", true], ["#58c47c", "Current limit (10 RPM)"]])}</div>
<div class="row">
 <div class="card"><h2>Evening peak by stage</h2><table>
  <tr><th></th><th>Launch</th><th>Month 6</th><th>Month 12</th></tr>
  ${[
    ["Visitors per day", (d) => fmt(d)],
    ["Active users on the site", (d) => fmt(active(d))],
    ["Players looked up / min (avg)", (d) => fmt(perMin(d, PEAK))],
    ["Players looked up / min (busiest)", (d) => fmt(perMin(d, PEAK) * BURST)],
    ["Requests / min (avg)", (d) => fmt(perMin(d, PEAK) * REQ_PER_LOOKUP)],
    ["Requests / min (busiest)", (d) => fmt(perMin(d, PEAK) * REQ_PER_LOOKUP * BURST)],
  ].map(([t, f]) => `<tr><td>${t}</td><td class="n">${f(months[0])}</td><td class="n">${f(months[5])}</td><td>${f(months[11])}</td></tr>`).join("")}
 </table></div>
 <div class="card"><h2>Model inputs</h2><table>
  <tr><td>Sessions per visitor per day</td><td>${SESSIONS}</td></tr>
  <tr><td>Distinct players per session (self + squad mates)</td><td>${PLAYERS_PER_SESSION.toFixed(1)}</td></tr>
  <tr><td>Not already fresh in cache (15-min player / 30-min summaries)</td><td>${UNCACHED * 100}%</td></tr>
  <tr><td>Requests per lookup (4 + 40% × 2 detail + 15% × 6 refresh)</td><td>${REQ_PER_LOOKUP}</td></tr>
  <tr><td>Daily traffic in the evening peak hour</td><td>${Math.round(PEAK * 100)}%</td></tr>
  <tr><td>Busiest-minute factor / average session length</td><td>× ${BURST} / ${SESSION_MIN} min</td></tr>
 </table></div>
</div>
<p class="note">Projection, not measured traffic. Only player, season, ranked, lifetime and mastery requests are counted; /matches and telemetry are not rate limited and every match is downloaded once and stored, so match pages, combat maps and 2D replays add no rate-limited load. Leaderboards (1 request per region every 30 minutes) and the season list (cached 6 hours) add under 1 request per minute. All requests pass through one shared budget that honours X-RateLimit-* and 429.</p>
</div></body></html>`;
writeFileSync(join(out, "projection.html"), html);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1.5 });
await p.goto("file:///" + join(out, "projection.html"));
await p.screenshot({ path: join(out, "01-projection.png"), fullPage: true });
await b.close();
console.log("saved 01-projection.png", fmt(l), fmt(g), fmt(avgRpm[0]), fmt(avgRpm[11]), fmt(burstRpm[0]), fmt(burstRpm[11]));
