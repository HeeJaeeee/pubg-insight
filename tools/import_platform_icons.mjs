#!/usr/bin/env node
/**
 * Imports the platform marks that pubg.com itself uses in its "PLAY NOW" platform list
 * (inline SVGs `base-svg--icon-<platform>` on https://pubg.com/ko/main).
 *
 * Output:
 *  - apps/web/public/assets/v2/platforms/<platform>.svg        (local copies, no hotlinking)
 *  - apps/web/src/v2/assets/platform-icons.generated.json       (sha256 provenance)
 *
 * The marks are rendered as CSS masks (shape only, tinted by the UI), so their original
 * fills do not matter. Usage: node tools/import_platform_icons.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "apps", "web");
const IMG_OUT = join(WEB, "public", "assets", "v2", "platforms");
const JSON_OUT = join(WEB, "src", "v2", "assets", "platform-icons.generated.json");
const SOURCE = "https://pubg.com/ko/main";
/** pubg.com icon name → PUBG API platform shard used by PUBG Insight. */
const WANTED = { steam: "steam", xbox: "xbox", playstation: "psn" };
/**
 * Kakao: user decision (round 5) — the KakaoTalk speech-bubble symbol instead of the Kakao Games
 * wordmark. Source is the KakaoTalk logo on Wikimedia Commons (public domain, simple geometry);
 * the bubble and the "TALK" letters are merged with even-odd fill so the letters read as cut-outs.
 */
const KAKAOTALK_SOURCE = "https://upload.wikimedia.org/wikipedia/commons/e/e3/KakaoTalk_logo.svg";

const res = await fetch(SOURCE, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(60_000) });
if (!res.ok) throw new Error(`${res.status} ${SOURCE}`);
const html = await res.text();

await mkdir(IMG_OUT, { recursive: true });
const icons = {};
for (const [iconName, platform] of Object.entries(WANTED)) {
  const marker = `base-svg--icon-${iconName}`;
  const at = html.indexOf(marker);
  if (at === -1) throw new Error(`icon ${iconName} not found on ${SOURCE}`);
  const start = html.indexOf("<svg", at);
  const end = html.indexOf("</svg>", start);
  if (start === -1 || end === -1) throw new Error(`svg for ${iconName} not parseable`);
  let svg = html.slice(start, end + "</svg>".length);
  // strip framework attributes (data-v-*) and make it a standalone file
  svg = svg.replace(/\sdata-v-[a-z0-9]+(="[^"]*")?/g, "");
  if (!svg.includes("xmlns=")) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  const buf = Buffer.from(`${svg}\n`, "utf8");
  await writeFile(join(IMG_OUT, `${platform}.svg`), buf);
  icons[platform] = {
    source_icon: iconName,
    local_path: `/assets/v2/platforms/${platform}.svg`,
    bytes: buf.length,
    sha256: createHash("sha256").update(buf).digest("hex"),
  };
}

{
  const res = await fetch(KAKAOTALK_SOURCE, { headers: { "User-Agent": "PUBGInsight/1.0 (asset import)" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${res.status} ${KAKAOTALK_SOURCE}`);
  const original = Buffer.from(await res.arrayBuffer());
  const paths = [...original.toString("utf8").matchAll(/<path([^>]*)\sd="([^"]+)"/g)].map((m) => ({ fill: /fill="([^"]+)"/.exec(m[1])?.[1], d: m[2] }));
  // [0] yellow rounded square (dropped), [1] black bubble, [2] yellow "TALK" letters
  const bubble = paths.find((p) => !p.fill)?.d;
  const letters = paths.filter((p) => p.fill && !p.d.startsWith("M256"));
  if (!bubble || letters.length !== 1) throw new Error("unexpected KakaoTalk SVG structure");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="20 30 216 206"><path fill="#000" fill-rule="evenodd" d="${bubble} ${letters[0].d}"/></svg>\n`;
  const buf = Buffer.from(svg, "utf8");
  await writeFile(join(IMG_OUT, "kakao.svg"), buf);
  icons.kakao = {
    source_icon: "KakaoTalk symbol",
    source_url: KAKAOTALK_SOURCE,
    source_sha256: createHash("sha256").update(original).digest("hex"),
    local_path: "/assets/v2/platforms/kakao.svg",
    bytes: buf.length,
    sha256: createHash("sha256").update(buf).digest("hex"),
  };
}

await writeFile(
  JSON_OUT,
  `${JSON.stringify({ schema: "pubg-insight.v2.platform-icons/1", source: SOURCE, accessed_at: new Date().toISOString().slice(0, 10), runtime_hotlinking: false, icons }, null, 2)}\n`,
);
console.log(`icons=${Object.keys(icons).join(",")}`);
