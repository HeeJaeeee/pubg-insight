#!/usr/bin/env node
/**
 * Real-origin acceptance for the v2 release (read-only: never signs up, logs in or writes).
 * 1440 / 1024 / 390: product pages render with live data, Kakao is offered, legal pages carry
 * the operator identity, lab routes stay private, legacy routes forward to v2, no overflow,
 * no broken images, no failed same-origin requests.
 */
import { chromium } from "@playwright/test";

const origin = process.argv[2] ?? "https://pubginsight.com";
const PLAYER = "/v2/players/steam/kwonyeoungeun";
const fail = [];
const check = (ok, msg) => {
  console.log(ok ? "PASS" : "FAIL", msg);
  if (!ok) fail.push(msg);
};

const browser = await chromium.launch();
const ctx = await browser.newContext();
for (const [from, to] of [
  ["/", "/v2"],
  ["/login", "/v2/login"],
  ["/signup", "/v2/signup"],
  ["/players/steam/kwonyeoungeun", PLAYER],
]) {
  const r = await ctx.request.get(`${origin}${from}`, { maxRedirects: 0 });
  check(r.status() === 307 && new URL(r.headers().location, origin).pathname === to, `redirect ${from} -> ${to} (${r.status()})`);
}
for (const p of ["/lab", "/lab/home", "/lab/player"]) {
  const r = await ctx.request.get(`${origin}${p}`);
  check(r.status() === 404, `lab stays private ${p} (${r.status()})`);
}
const bad = await ctx.request.get(`${origin}/api/v1/players/steam/kwonyeoungeun/matches?match_type=airoyale&game_mode=squad`);
check(bad.status() === 422 || bad.status() === 400, `mode filter rejects invalid match_type (${bad.status()})`);
const mode = await ctx.request.get(`${origin}/api/v1/players/steam/kwonyeoungeun/matches?match_type=competitive&game_mode=squad-fpp`);
const modeJson = await mode.json();
check(mode.ok() && modeJson.match_type === "competitive" && typeof modeJson.stored_match_count === "number", `mode endpoint live (stored=${modeJson.stored_match_count}, matches=${modeJson.matches?.length}, collecting=${modeJson.unresolved_match_count})`);
await ctx.close();

for (const [vp, size] of [["1440", { width: 1440, height: 900 }], ["1024", { width: 1024, height: 768 }], ["390", { width: 390, height: 844 }]]) {
  for (const path of ["/v2", PLAYER, `${PLAYER}?view=detail`, "/v2/leaderboards", "/v2/compare", "/v2/login", "/v2/signup", "/v2/reset-password", "/v2/privacy", "/v2/terms", "/v2/no-such-page"]) {
    const page = await browser.newPage({ viewport: size, colorScheme: "dark", reducedMotion: "reduce" });
    const failed = [];
    page.on("response", (r) => {
      const u = new URL(r.url());
      if (u.origin === origin && r.status() >= 400 && !/no-such-page/.test(u.pathname)) failed.push(`${r.status()} ${u.pathname}`);
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 140)));
    await page.goto(`${origin}${path}`, { waitUntil: "networkidle", timeout: 120_000 });
    await page.waitForTimeout(path.startsWith(PLAYER) ? 2500 : 600);
    const r = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith("data:")).length,
      h1: document.querySelector("h1")?.textContent?.trim() ?? "",
    }));
    const tag = `${vp} ${path}`;
    check(r.overflow <= 0, `${tag} no overflow`);
    check(r.broken === 0, `${tag} no broken images`);
    check(failed.length === 0, `${tag} no failed requests ${failed.slice(0, 3).join(", ")}`);
    check(errors.length === 0, `${tag} no page errors ${errors.slice(0, 2).join(" | ")}`);
    if (path === "/v2/login" || path === "/v2/signup") check(await page.getByRole("button", { name: "카카오톡으로 계속하기" }).isVisible(), `${tag} offers Kakao`);
    if (path === "/v2/privacy") {
      const text = await page.locator("main").innerText();
      check(text.includes("김재희") && text.includes("gogoomandoo1@gmail.com") && !text.includes("설정 필요"), `${tag} operator identity published`);
    }
    if (path === PLAYER) {
      check(/kwonyeoungeun/i.test(r.h1), `${tag} player page renders (${r.h1})`);
      const search = page.getByRole("search", { name: "플레이어 검색" });
      check(await search.isVisible(), `${tag} header search visible`);
    }
    await page.close();
  }
}
await browser.close();
if (fail.length) {
  console.log(`\n${fail.length} FAILED`);
  process.exit(1);
}
console.log("\nALL PASS");
