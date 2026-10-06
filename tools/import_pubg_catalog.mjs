#!/usr/bin/env node
/**
 * Imports the official pubg.com game-info weapon catalog (Korean locale):
 *  - official Korean display names for every weapon and attachment;
 *  - attachment ("add-on") images, which cover newer parts missing from
 *    pubg/api-assets (e.g. 제동기, 틸티드 그립, 하이브리드 스코프).
 *
 * Output:
 *  - apps/web/public/assets/v2/catalog/add-on/<slug>.webp   (local copies, no hotlinking)
 *  - apps/web/src/v2/assets/catalog.generated.json          (names + sha256 provenance)
 *
 * Usage: node tools/import_pubg_catalog.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "apps", "web");
const IMG_OUT = join(WEB, "public", "assets", "v2", "catalog", "add-on");
const JSON_OUT = join(WEB, "src", "v2", "assets", "catalog.generated.json");
const SOURCE = "https://pubg.com/ko/game-info/weapons/ar";
const ADDON = /^https:\/\/wstatic-prod\.pubg\.com\/web\/live\/static\/game-info\/weapons\/images\/add-on\/img-weapons-add-on-([A-Za-z0-9_\-]+)\.webp$/;
const VIEWER = /^https:\/\/wstatic-prod\.pubg\.com\/web\/live\/static\/game-info\/weapons\/images\/viewer\/img-weapons-([a-z0-9_\-]+)\.webp$/;

async function get(url) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

const html = (await (await get(SOURCE)).text()).replace(/\\u002F/g, "/");
// The Nuxt payload is a flat array of strings: …,"<name>","<image url>",…
const strings = [...html.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);

const weapons = {};
const attachments = {};
for (let i = 1; i < strings.length; i++) {
  const s = strings[i];
  let m = VIEWER.exec(s);
  if (m) {
    // payload order for weapons: "<slug>","<name>","<viewer url>"
    if (strings[i - 2] === m[1] && !weapons[m[1]]) weapons[m[1]] = { name: strings[i - 1] };
    continue;
  }
  m = ADDON.exec(s);
  if (m && !/^(sights|magazines|muzzle|rail|buttstock)/.test(m[1])) continue; // add-on-<weapon> diagrams
  if (m && !attachments[m[1]]) {
    const name = strings[i - 1];
    if (name && !/^https?:/.test(name) && name.length < 40) attachments[m[1]] = { name, source_url: s };
  }
}

const { createRequire } = await import("node:module");
const sharp = createRequire(createRequire(join(WEB, "package.json")).resolve("next"))("sharp");

await mkdir(IMG_OUT, { recursive: true });
for (const [slug, entry] of Object.entries(attachments)) {
  const original = Buffer.from(await (await get(entry.source_url)).arrayBuffer());
  entry.source_sha256 = createHash("sha256").update(original).digest("hex");
  // chips render at ≤ 56 CSS px; 256 px covers 4× density without shipping ~1.4k px originals
  const buf = await sharp(original).trim().resize({ width: 256, height: 256, fit: "inside" }).webp({ quality: 86, alphaQuality: 92 }).toBuffer();
  await writeFile(join(IMG_OUT, `${slug}.webp`), buf);
  Object.assign(entry, {
    local_path: `/assets/v2/catalog/add-on/${slug}.webp`,
    bytes: buf.length,
    sha256: createHash("sha256").update(buf).digest("hex"),
  });
}

const out = {
  schema: "pubg-insight.v2.catalog/1",
  source: SOURCE,
  accessed_at: new Date().toISOString().slice(0, 10),
  runtime_hotlinking: false,
  weapons,
  attachments,
};
await writeFile(JSON_OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(`weapons=${Object.keys(weapons).length} attachments=${Object.keys(attachments).length}`);
