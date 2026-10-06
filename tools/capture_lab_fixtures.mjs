#!/usr/bin/env node
/**
 * Capture real public /api/v1 product responses into a v2 lab fixture bundle.
 * Read-only GET requests against the public product API (no auth, no mutation).
 *
 * Usage: node tools/capture_lab_fixtures.mjs <platform> <playerName> [origin]
 * Output: apps/web/src/v2/lab/fixtures/<platform>-<playerName>.json
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [platform, playerName, origin = "https://pubginsight.com"] = process.argv.slice(2);
if (!platform || !playerName) {
  console.error("usage: node tools/capture_lab_fixtures.mjs <platform> <playerName> [origin]");
  process.exit(2);
}
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "apps", "web", "src", "v2", "lab", "fixtures");
const enc = encodeURIComponent;
const base = `${origin}/api/v1/players/${enc(platform)}/${enc(playerName)}`;

async function get(url) {
  let res;
  try {
    res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
  } catch (err) {
    console.warn(`  timeout/error ${url}: ${err.message}`);
    return null;
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    console.warn(`  ${res.status} ${url}`);
    return null;
  }
  return body;
}

const player = await get(base);
if (!player) process.exit(1);
const [matches, weapons, season, ranked, lifetime] = await Promise.all([
  get(`${base}/matches`),
  get(`${base}/weapons`),
  get(`${base}/seasons/current`),
  get(`${base}/seasons/current/ranked`),
  get(`${base}/lifetime`),
]);

// Guns first: throwables/utility deal little or no attributed damage and carry no attachments.
const weaponIds = (weapons?.weapons ?? [])
  .filter((w) => (w.damage ?? 0) > 0 && !/Grenade|Molotov|SmokeBomb|FlashBang|C4|Sticky/.test(w.weapon_item_id))
  .sort((a, b) => (b.usage_match_count ?? 0) - (a.usage_match_count ?? 0) || (b.damage ?? 0) - (a.damage ?? 0))
  .map((w) => w.weapon_item_id);
const attachments = {};
for (const id of weaponIds) {
  attachments[id] = await get(`${base}/weapons/${enc(id)}/attachments`);
}
const matchDetails = {};
for (const m of (matches?.matches ?? []).slice(0, 4)) {
  matchDetails[m.match_id] = await get(`${origin}/api/v1/matches/${enc(platform)}/${enc(m.match_id)}`);
}

const bundle = {
  captured_at: new Date().toISOString(),
  origin,
  player,
  matches,
  weapons,
  season,
  ranked,
  lifetime,
  attachments,
  matchDetails,
};
if (!matches || !weapons) {
  console.error("core responses missing (upstream timeout?) — refusing to overwrite the existing fixture");
  process.exit(1);
}
await mkdir(OUT, { recursive: true });
const file = join(OUT, `${platform}-${playerName}.json`);
await writeFile(file, `${JSON.stringify(bundle, null, 2)}\n`);
console.log(`wrote ${file}`);
console.log(
  `state=${player.state} matches=${matches?.matches?.length ?? 0} weapons=${weapons?.weapons?.length ?? 0} attachments=${Object.keys(attachments).length}`,
);
