#!/usr/bin/env node
/**
 * Site defect sweep: visits v2 + lab pages at 1440 and 390, collects internal links and checks
 * their HTTP status, and reports broken images, failed same-origin requests, console errors,
 * horizontal overflow, missing <h1>, duplicate ids and unlabeled form controls.
 */
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "http://localhost:3107";
const PAGES = [
  "/v2",
  "/v2/leaderboards",
  "/v2/compare",
  "/v2/login",
  "/v2/signup",
  "/v2/reset-password",
  "/v2/verified",
  "/v2/privacy",
  "/v2/terms",
  "/v2/does-not-exist",
  "/lab/home",
  "/lab/player?fixture=gunerge",
  "/lab/player?fixture=gunerge&view=detail",
  "/lab/player?fixture=chocoTaco",
  "/lab/match?fixture=gunerge",
  "/lab/leaderboard",
  "/lab/compare",
];
// backend-less local run: product API failures on data pages are expected, not defects
const EXPECTED_API = /\/api\/(v1|auth)\//;
const problems = [];
const note = (p, msg) => problems.push(`${p}: ${msg}`);
const links = new Set();

const browser = await chromium.launch();
for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]]) {
  for (const path of PAGES) {
    const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
    const errors = [];
    page.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource|ERR_CONNECTION|fetch|hydrat.*bis_skin/i.test(m.text())) errors.push(m.text().slice(0, 160));
    });
    page.on("pageerror", (e) => errors.push(`pageerror ${String(e).slice(0, 160)}`));
    page.on("response", (r) => {
      const u = new URL(r.url());
      if (u.origin === origin && r.status() >= 400 && !EXPECTED_API.test(u.pathname) && !/does-not-exist/.test(u.pathname)) note(`${vp} ${path}`, `HTTP ${r.status()} ${u.pathname}`);
    });
    await page.goto(`${origin}${path}`, { waitUntil: "networkidle", timeout: 120_000 }).catch((e) => note(`${vp} ${path}`, `goto ${e}`));
    await page.waitForTimeout(500);
    const report = await page.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((e) => e.id).filter(Boolean);
      const dup = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
      const brokenImgs = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith("data:")).map((i) => i.src);
      const unlabeled = [...document.querySelectorAll("input:not([type=hidden]), select, textarea")]
        .filter((el) => !(el.labels && el.labels.length) && !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby"))
        .map((el) => el.outerHTML.slice(0, 80));
      const buttons = [...document.querySelectorAll("button, a[href]")].filter((el) => !(el.textContent || "").trim() && !el.getAttribute("aria-label") && !el.getAttribute("title") && !el.querySelector("img[alt]:not([alt=''])")).map((el) => el.outerHTML.slice(0, 80));
      const hrefs = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        h1: document.querySelectorAll("h1").length,
        dup,
        brokenImgs,
        unlabeled,
        buttons,
        hrefs,
      };
    });
    const tag = `${vp} ${path}`;
    if (report.overflow > 0) note(tag, `horizontal overflow ${report.overflow}px`);
    if (report.h1 !== 1 && !path.startsWith("/lab/match")) note(tag, `h1 count ${report.h1}`);
    if (report.dup.length) note(tag, `duplicate ids ${report.dup.join(",")}`);
    if (report.brokenImgs.length) note(tag, `broken images ${report.brokenImgs.slice(0, 3).join(" ")}`);
    if (report.unlabeled.length) note(tag, `unlabeled controls ${report.unlabeled.slice(0, 2).join(" | ")}`);
    if (report.buttons.length) note(tag, `nameless buttons/links ${report.buttons.slice(0, 2).join(" | ")}`);
    for (const e of errors) note(tag, `console ${e}`);
    for (const h of report.hrefs) if (h && h.startsWith("/") && !h.startsWith("//")) links.add(h.split("#")[0]);
    await page.close();
  }
}
// every internal link must resolve (200/3xx); player/match links need the backend so only check the route exists
const ctx = await browser.newContext();
for (const href of [...links].sort()) {
  const res = await ctx.request.get(`${origin}${href}`, { maxRedirects: 0, timeout: 120_000 }).catch((e) => ({ status: () => `ERR ${e}` }));
  const status = res.status();
  if (!(typeof status === "number" && status < 400)) note("link", `${href} -> ${status}`);
}
console.log(`checked ${PAGES.length * 2} page views, ${links.size} internal links`);
await browser.close();
if (problems.length) {
  console.log([...new Set(problems)].join("\n"));
  process.exit(1);
}
console.log("NO DEFECTS FOUND");
