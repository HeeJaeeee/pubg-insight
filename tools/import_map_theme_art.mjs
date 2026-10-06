#!/usr/bin/env node
/**
 * Imports one official themed scene per map from the pubg.com map pages
 * (https://pubg.com/en/game-info/maps/<slug>, "gallery image" carousel, first slide).
 * Used where a mood image is needed and pubg/api-assets only has the flat minimap
 * (Taego, Deston, Rondo …) and for the landscape recent-match row backgrounds.
 *
 * Output:
 *  - apps/web/public/assets/v2/map-theme/<Stem>.webp   (≤ 960px wide, local copies)
 *  - apps/web/src/v2/assets/map-theme.generated.json   (source URL + sha256 provenance)
 *
 * Usage: node tools/import_map_theme_art.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "apps", "web");
const IMG_OUT = join(WEB, "public", "assets", "v2", "map-theme");
const JSON_OUT = join(WEB, "src", "v2", "assets", "map-theme.generated.json");
/** api-assets art stem -> pubg.com map page slug */
const MAPS = {
  Erangel: "erangel",
  Miramar: "miramar",
  Sanhok: "sanhok",
  Vikendi: "vikendi",
  Karakin: "karakin",
  Paramo: "paramo",
  Taego: "taego",
  Deston: "deston",
  Rondo: "rondo",
  // Haven: pubg.com has no Haven page (it falls back to Erangel's gallery) — no themed art.
};
const sharp = createRequire(createRequire(join(WEB, "package.json")).resolve("next"))("sharp");

async function get(url) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

await mkdir(IMG_OUT, { recursive: true });
const maps = {};
for (const [stem, slug] of Object.entries(MAPS)) {
  const page = `https://pubg.com/en/game-info/maps/${slug}`;
  let html;
  try {
    html = (await (await get(page)).text()).replace(/\\u002F/g, "/");
  } catch (e) {
    console.warn(`skip ${stem}: ${e.message}`);
    continue;
  }
  const first = /<img src="(https:\/\/wstatic-prod\.pubg\.com\/[^"]+\.(?:webp|jpe?g|png))" alt="gallery image"/.exec(html)?.[1];
  if (!first) {
    console.warn(`skip ${stem}: no gallery image on ${page}`);
    continue;
  }
  const original = Buffer.from(await (await get(first)).arrayBuffer());
  const buf = await sharp(original).resize({ width: 960, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  const meta = await sharp(buf).metadata();
  await writeFile(join(IMG_OUT, `${stem}.webp`), buf);
  maps[stem] = {
    source_page: page,
    source_url: first,
    source_sha256: createHash("sha256").update(original).digest("hex"),
    local_path: `/assets/v2/map-theme/${stem}.webp`,
    width: meta.width,
    height: meta.height,
    sha256: createHash("sha256").update(buf).digest("hex"),
  };
  console.log(`${stem} <- ${first}`);
}
await writeFile(
  JSON_OUT,
  `${JSON.stringify({ schema: "pubg-insight.v2.map-theme/1", accessed_at: new Date().toISOString().slice(0, 10), runtime_hotlinking: false, maps }, null, 2)}\n`,
);
