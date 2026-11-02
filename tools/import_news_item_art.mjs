#!/usr/bin/env node
/**
 * Imports official item art for items that exist in telemetry but are absent from both
 * pubg/api-assets and the pubg.com game-info catalog. Every source is an image published
 * by KRAFTON on an official pubg.com news page; the crop isolates the item itself.
 *
 * Output:
 *  - apps/web/public/assets/v2/news-art/<telemetry id>.webp   (local copies, no hotlinking)
 *  - apps/web/src/v2/assets/news-art.generated.json           (sha256 provenance + crop)
 *
 * Usage: node tools/import_news_item_art.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "apps", "web");
const IMG_OUT = join(WEB, "public", "assets", "v2", "news-art");
const JSON_OUT = join(WEB, "src", "v2", "assets", "news-art.generated.json");

/** kind "scene" = in-game screenshot crop (opaque background), not a transparent render. */
const MANIFEST = [
  {
    id: "Item_Weapon_CoverStructDropHandFlare_C",
    name_ko: "긴급 엄폐 신호탄",
    kind: "render",
    // No official transparent art exists (absent from pubg/api-assets, pubg.com catalog and op.gg); the official
    // patch-note screenshot (pubg.com/ko/news/6996) was a crop on sand. Transparent 1000px render from namu.wiki.
    source_page: "https://namu.wiki/w/PUBG:%20BATTLEGROUNDS/%EC%95%84%EC%9D%B4%ED%85%9C",
    source_section: "item image (community wiki)",
    source_url: "https://i.namu.wiki/i/1SPv3dPg1Ci3R33mp6V_hPSuV_w9pevP4FM6hup21hsxMVFUj_MV4t30-5DMie-AJ6j9J7jCqUvqmicYEFnOGbgFCW-v_zmpc5Dp5GsSi0XSkOBarygI-rpx3Ebaw2YBJWthz6-QRgTNijGiCACu2Q.webp",
  },
  {
    id: "Item_Weapon_Ziplinegun_C",
    name_ko: "집라인 건",
    kind: "scene",
    source_page: "https://pubg.com/en/news/7369",
    source_section: "Patch Notes - Update 29.2 / Zipline Gun",
    source_url: "https://wstatic-prod-boc.krafton.com/common/news/20240513/lK3yT1Ii.jpg",
    crop: { left: 40, top: 290, width: 840, height: 580 },
  },
  {
    id: "Item_Attach_Weapon_Upper_Thermal_C",
    name_ko: "열화상 스코프",
    kind: "scene",
    // Official PUBG announcement (Steam, gid 3942305442243618603, 2021-01-07); same article as pubg.com/en/news/1676
    source_page: "https://store.steampowered.com/news/app/578080/view/3942305442243618603",
    source_section: "PUBG LABS: Thermal Scope Mode",
    source_url: "https://clan.akamai.steamstatic.com/images/27971017/a335c9801cefd6f46402bfef570ff5aa5bd89ae2.png",
    crop: { left: 230, top: 180, width: 1510, height: 640 },
  },
  // Tier insignias added in Update 36.1 (absent from pubg/api-assets and larger than the 170px official screen crop):
  // transparent 600px renders served by pubg.op.gg. Third-party host, downloaded once at import time (no runtime hotlinking).
  ...[1, 2, 3, 4, 5].map((n) => ({
    id: `Insignia_Crystal-${n}`,
    name_ko: `크리스탈 ${n}`,
    kind: "render",
    source_page: "https://pubg.op.gg/leaderboard",
    source_section: "tier insignia (community tracker)",
    source_url: `https://s-pubg.op.gg/images/tier/competitive/Crystal-${n}.png`,
  })),
  {
    id: "Insignia_Survivor",
    name_ko: "서바이버",
    kind: "render",
    source_page: "https://pubg.op.gg/leaderboard",
    source_section: "tier insignia (community tracker)",
    source_url: "https://s-pubg.op.gg/images/tier/competitive/Survivor-1.png",
  },
];

const sharp = createRequire(createRequire(join(WEB, "package.json")).resolve("next"))("sharp");

async function get(url) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

await mkdir(IMG_OUT, { recursive: true });
const items = {};
for (const entry of MANIFEST) {
  const original = await get(entry.source_url);
  const base = entry.crop ? sharp(original).extract(entry.crop) : sharp(original);
  const buf = await base.resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true }).webp({ quality: entry.crop ? 86 : 92 }).toBuffer();
  const meta = await sharp(buf).metadata();
  await writeFile(join(IMG_OUT, `${entry.id}.webp`), buf);
  items[entry.id] = {
    ...entry,
    source_sha256: createHash("sha256").update(original).digest("hex"),
    local_path: `/assets/v2/news-art/${entry.id}.webp`,
    width: meta.width,
    height: meta.height,
    bytes: buf.length,
    sha256: createHash("sha256").update(buf).digest("hex"),
  };
}

await writeFile(
  JSON_OUT,
  `${JSON.stringify({ schema: "pubg-insight.v2.news-art/1", accessed_at: new Date().toISOString().slice(0, 10), runtime_hotlinking: false, items }, null, 2)}\n`,
);
console.log(`items=${Object.keys(items).length}`);
