#!/usr/bin/env node
/**
 * Build zoomable map tile pyramids from the official pubg/api-assets high-resolution maps.
 *
 * Usage: node tools/build_map_tiles.mjs [--only Erangel,Miramar] [--cache <dir>]
 *
 * - Source: Assets/Maps/<stem>_Main_No_Text_High_Res.png at the same pinned commit as
 *   tools/import_api_assets.mjs. In the upstream repo these are Git LFS pointers; the real file
 *   is downloaded from GitHub's LFS media endpoint and verified against the pointer's sha256.
 * - Output: apps/web/public/assets/v2/MapTiles/<stem>/<z>/<x>_<y>.webp, 256 px tiles,
 *   z = 0..maxZoom where level z is (256 · 2^z) px square. The depth follows the map's world size
 *   so every map reaches ~1 px per metre: 8×8 km maps keep the full 8192 px source (z5), smaller
 *   maps stop at 4096 px (z4) — deeper levels there would only upscale.
 * - Index: apps/web/src/v2/assets/map-tiles.generated.json (stem → { maxZoom, tileSize, oid }),
 *   and provenance entries appended to public/assets/v2/MapTiles/manifest.json.
 * Identical sources (same LFS oid, e.g. Training = Camp_Jackal) are tiled once and aliased.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "pubg/api-assets";
const COMMIT = "32b13b51128b8d8909ae5e77f3b833e01230b24d";
const TILE = 256;
/** Stems used by the v2 registry (MAP_ART_STEM) → deepest tile level. */
const MAPS = {
  Erangel: 5,
  Miramar: 5,
  Taego: 5,
  Vikendi: 5,
  Deston: 5,
  Rondo: 5,
  Sanhok: 4,
  Paramo: 4,
  Karakin: 4,
  Camp_Jackal: 4,
  Haven: 4,
};
const WEBP_QUALITY = 80;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "apps", "web");
const OUT = join(WEB, "public", "assets", "v2", "MapTiles");
const INDEX = join(WEB, "src", "v2", "assets", "map-tiles.generated.json");

const requireFromNext = createRequire(createRequire(join(WEB, "package.json")).resolve("next"));
const sharp = requireFromNext("sharp");
sharp.cache(false);
sharp.concurrency(2);

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
};
const ONLY = arg("--only")?.split(",").filter(Boolean) ?? null;
const CACHE = arg("--cache") ?? join(ROOT, ".ai-bridge", "runtime", "map-src-cache");

async function fetchOk(url, attempts = 4) {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { headers: { "User-Agent": "pubg-insight-map-tiles" } });
    if (res.ok) return res;
    if (i >= attempts || (res.status < 500 && res.status !== 429)) throw new Error(`${res.status} for ${url}`);
    await new Promise((r) => setTimeout(r, 1000 * i));
  }
}

function parsePointer(text) {
  const oid = /oid sha256:([0-9a-f]{64})/.exec(text)?.[1];
  const size = Number(/size (\d+)/.exec(text)?.[1]);
  if (!oid || !size) throw new Error(`not a Git LFS pointer: ${text.slice(0, 80)}`);
  return { oid, size };
}

async function loadSource(path, pointer) {
  await mkdir(CACHE, { recursive: true });
  const cached = join(CACHE, `${pointer.oid}.png`);
  let buf = existsSync(cached) ? await readFile(cached) : null;
  if (!buf) {
    const url = `https://media.githubusercontent.com/media/${REPO}/${COMMIT}/${path.split("/").map(encodeURIComponent).join("/")}`;
    buf = Buffer.from(await (await fetchOk(url)).arrayBuffer());
  }
  const digest = createHash("sha256").update(buf).digest("hex");
  if (buf.length !== pointer.size || digest !== pointer.oid) throw new Error(`LFS verification failed for ${path}`);
  if (!existsSync(cached)) await writeFile(cached, buf);
  return buf;
}

async function tile(stem, source, maxZ) {
  const dir = join(OUT, stem);
  await rm(dir, { recursive: true, force: true });
  const top = TILE * 2 ** maxZ;
  // one resample of the huge source, then every level from that raster
  const base = await sharp(source, { limitInputPixels: false }).resize(top, top, { fit: "fill", kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true });
  let files = 0;
  let bytes = 0;
  for (let z = 0; z <= maxZ; z++) {
    const size = TILE * 2 ** z;
    const level =
      z === maxZ
        ? base.data
        : await sharp(base.data, { raw: base.info }).resize(size, size, { kernel: "lanczos3" }).raw().toBuffer();
    const info = { width: size, height: size, channels: base.info.channels };
    const n = 2 ** z;
    await mkdir(join(dir, String(z)), { recursive: true });
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const out = await sharp(level, { raw: info })
          .extract({ left: x * TILE, top: y * TILE, width: TILE, height: TILE })
          .webp({ quality: WEBP_QUALITY, effort: 5 })
          .toBuffer();
        await writeFile(join(dir, String(z), `${x}_${y}.webp`), out);
        files += 1;
        bytes += out.length;
      }
    }
  }
  return { files, bytes };
}

async function main() {
  const tree = await (await fetchOk(`https://api.github.com/repos/${REPO}/git/trees/${COMMIT}?recursive=1`)).json();
  if (tree.truncated) throw new Error("tree listing truncated");
  const sources = tree.tree
    .filter((e) => e.type === "blob" && /^Assets\/Maps\/[A-Za-z_]+_Main_No_Text_High_Res\.png$/.test(e.path))
    .map((e) => ({ path: e.path, stem: e.path.slice("Assets/Maps/".length).replace(/_Main_No_Text_High_Res\.png$/, "") }))
    .filter((s) => s.stem in MAPS && (!ONLY || ONLY.includes(s.stem)));

  const index = existsSync(INDEX) ? JSON.parse(await readFile(INDEX, "utf8")) : { source_commit: COMMIT, tileSize: TILE, maps: {} };
  index.source_commit = COMMIT;
  index.tileSize = TILE;
  const byOid = new Map(Object.entries(index.maps).map(([stem, m]) => [m.oid, m.dir ?? stem]));
  for (const { path, stem } of sources) {
    const pointer = parsePointer(await (await fetchOk(`https://raw.githubusercontent.com/${REPO}/${COMMIT}/${path}`)).text());
    const alias = byOid.get(pointer.oid);
    const maxZ = MAPS[stem];
    if (alias && alias !== stem && existsSync(join(OUT, alias))) {
      index.maps[stem] = { dir: alias, maxZoom: index.maps[alias]?.maxZoom ?? maxZ, oid: pointer.oid, source: path };
      console.log(`${stem}: same source as ${alias}, aliased`);
      continue;
    }
    const started = Date.now();
    const source = await loadSource(path, pointer);
    const { files, bytes } = await tile(stem, source, maxZ);
    index.maps[stem] = { dir: stem, maxZoom: maxZ, oid: pointer.oid, source: path, files, bytes };
    byOid.set(pointer.oid, stem);
    console.log(`${stem}: ${files} tiles, ${(bytes / 1048576).toFixed(1)} MiB, ${((Date.now() - started) / 1000).toFixed(0)} s`);
  }
  index.maps = Object.fromEntries(Object.entries(index.maps).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(INDEX, `${JSON.stringify(index, null, 2)}\n`);
  await mkdir(OUT, { recursive: true });
  await writeFile(
    join(OUT, "manifest.json"),
    `${JSON.stringify(
      {
        schema: "pubg-insight.v2.map-tiles/1",
        source: `https://github.com/${REPO}`,
        source_commit: COMMIT,
        license_note: "Official PUBG API developer assets (Git LFS originals, sha256-verified); see docs/design/v2/ART_DIRECTION.md.",
        generated_by: "tools/build_map_tiles.mjs",
        tile_size: TILE,
        webp_quality: WEBP_QUALITY,
        maps: index.maps,
      },
      null,
      2,
    )}\n`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
