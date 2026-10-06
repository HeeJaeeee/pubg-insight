#!/usr/bin/env node
/**
 * Import the official pubg/api-assets repository at a pinned commit into the
 * v2 local asset tree, verifying every upstream blob by its Git SHA-1 and
 * writing a sha256 provenance manifest.
 *
 * Usage: node tools/import_api_assets.mjs [--dry-run]
 *
 * - Images   -> apps/web/public/assets/v2/<path under Assets/>
 *               (PNG/JPG larger than CONVERT_THRESHOLD_BYTES are re-encoded to WebP)
 * - Data     -> apps/web/src/v2/assets/data/<original path>
 * - Manifest -> apps/web/public/assets/v2/manifest.json
 *
 * ADR 0003 짠6: Logos, Teams, deprecated ranks, and Git LFS pointer stubs are excluded.
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "pubg/api-assets";
const COMMIT = "32b13b51128b8d8909ae5e77f3b833e01230b24d";
const CONVERT_THRESHOLD_BYTES = 60_000;
const WEBP_QUALITY = 84;
const MAX_EDGE = { Maps: 2048, MapSelection: 1280, "Icons/Insignias": 512, default: 1024 };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "apps", "web");
const PUBLIC_OUT = join(WEB, "public", "assets", "v2");
const DATA_OUT = join(WEB, "src", "v2", "assets", "data");
const DRY_RUN = process.argv.includes("--dry-run");

const requireFromNext = createRequire(createRequire(join(WEB, "package.json")).resolve("next"));
const sharp = requireFromNext("sharp");

const INCLUDE = [
  /^Assets\/Icons\/(CarePackage|Insignias|Item|Killfeed|Map)\//,
  /^Assets\/Item\//,
  /^Assets\/Maps\/.+_Low_Res\.png$/,
  /^Assets\/MapSelection\//,
  /^Assets\/Mastery\//,
  /^Assets\/Vehicle\//,
  /^dictionaries\/.+\.json$/,
  /^enums\/.+\.json$/,
  /^(seasons|survivalTitles)\.json$/,
];
const EXCLUDE = [/\[deprecated\]/i, /^Assets\/(Logos|Teams)\//, /_High_Res\.png$/];

function gitBlobSha(buffer) {
  return createHash("sha1").update(`blob ${buffer.length}\0`).update(buffer).digest("hex");
}
function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}
function maxEdgeFor(path) {
  for (const [prefix, edge] of Object.entries(MAX_EDGE)) {
    if (prefix !== "default" && path.startsWith(`Assets/${prefix}/`)) return edge;
  }
  return MAX_EDGE.default;
}

async function fetchWithRetry(url, attempts = 4) {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { headers: { "User-Agent": "pubg-insight-asset-import" } });
    if (res.ok) return res;
    if (i >= attempts || (res.status < 500 && res.status !== 429)) {
      throw new Error(`${res.status} ${res.statusText} for ${url}`);
    }
    await new Promise((r) => setTimeout(r, 500 * i));
  }
}

async function processEntry(entry) {
  const url = `https://raw.githubusercontent.com/${REPO}/${COMMIT}/${entry.path.split("/").map(encodeURIComponent).join("/")}`;
  const source = Buffer.from(await (await fetchWithRetry(url)).arrayBuffer());
  const blob = gitBlobSha(source);
  if (blob !== entry.sha) throw new Error(`Git blob mismatch for ${entry.path}: ${blob} != ${entry.sha}`);

  const isData = !entry.path.startsWith("Assets/");
  let outRel;
  let output = source;
  let format = posix.extname(entry.path).slice(1).toLowerCase();
  let width = null;
  let height = null;

  if (isData) {
    outRel = entry.path;
  } else {
    const assetRel = entry.path.slice("Assets/".length);
    const image = sharp(source);
    const meta = await image.metadata();
    width = meta.width ?? null;
    height = meta.height ?? null;
    if ((format === "png" || format === "jpg" || format === "jpeg") && source.length > CONVERT_THRESHOLD_BYTES) {
      const edge = maxEdgeFor(entry.path);
      output = await sharp(source)
        .resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
        .webp({ quality: WEBP_QUALITY, alphaQuality: 90, effort: 5 })
        .toBuffer();
      const outMeta = await sharp(output).metadata();
      width = outMeta.width ?? width;
      height = outMeta.height ?? height;
      format = "webp";
      outRel = assetRel.replace(/\.(png|jpe?g)$/i, ".webp");
    } else {
      outRel = assetRel;
    }
  }

  const target = join(isData ? DATA_OUT : PUBLIC_OUT, ...outRel.split("/"));
  if (!DRY_RUN) {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, output);
  }
  return {
    source_path: entry.path,
    source_git_blob_sha: entry.sha,
    source_bytes: source.length,
    local_path: isData ? `apps/web/src/v2/assets/data/${outRel}` : `/assets/v2/${outRel}`,
    kind: isData ? "data" : "image",
    format,
    bytes: output.length,
    sha256: sha256(output),
    width,
    height,
    transformed: output !== source,
  };
}

async function main() {
  const treeRes = await fetchWithRetry(`https://api.github.com/repos/${REPO}/git/trees/${COMMIT}?recursive=1`);
  const tree = await treeRes.json();
  if (tree.truncated) throw new Error("GitHub tree listing truncated; refusing partial import");

  const selected = tree.tree.filter(
    (e) => e.type === "blob" && INCLUDE.some((re) => re.test(e.path)) && !EXCLUDE.some((re) => re.test(e.path)),
  );
  console.log(`selected ${selected.length} of ${tree.tree.length} tree entries at ${COMMIT}`);

  if (!DRY_RUN) {
    await rm(PUBLIC_OUT, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    await rm(DATA_OUT, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }

  const results = [];
  let cursor = 0;
  const workers = Array.from({ length: 8 }, async () => {
    while (cursor < selected.length) {
      const entry = selected[cursor++];
      results.push(await processEntry(entry));
      if (results.length % 50 === 0) console.log(`  ${results.length}/${selected.length}`);
    }
  });
  await Promise.all(workers);
  results.sort((a, b) => a.source_path.localeCompare(b.source_path));

  const manifest = {
    schema: "pubg-insight.v2.asset-manifest/1",
    source: `https://github.com/${REPO}`,
    source_commit: COMMIT,
    license_note:
      "Official PUBG API developer assets; use governed by PUBG Terms of Use and the PUBG Content Creation Guideline (see docs/design/v2/ART_DIRECTION.md 짠9).",
    excluded: ["Assets/Logos/**", "Assets/Teams/**", "*[deprecated]*", "Assets/Maps/*_High_Res.png (Git LFS pointer stubs)"],
    generated_by: "tools/import_api_assets.mjs",
    entries: results,
  };
  const totalBytes = results.reduce((s, r) => s + r.bytes, 0);
  console.log(`imported ${results.length} files, ${(totalBytes / 1048576).toFixed(1)} MiB`);
  if (!DRY_RUN) {
    await writeFile(join(PUBLIC_OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    const index = buildIndex(results);
    await writeFile(
      join(WEB, "src", "v2", "assets", "asset-index.generated.json"),
      `${JSON.stringify({ source_commit: COMMIT, ...index })}\n`,
    );
  }
}

/** Compact client-side lookup: group -> file stem -> [src, width, height]. */
function buildIndex(results) {
  const groups = [
    ["hud", /^Assets\/Icons\/Item\//],
    ["items", /^Assets\/Item\//],
    ["maps", /^Assets\/Maps\//],
    ["mapSelection", /^Assets\/MapSelection\//],
    ["mapIcons", /^Assets\/Icons\/Map\//],
    ["insignias", /^Assets\/Icons\/Insignias\//],
    ["killfeed", /^Assets\/Icons\/Killfeed\//],
    ["carePackage", /^Assets\/Icons\/CarePackage\//],
    ["vehicles", /^Assets\/Vehicle\//],
    ["weaponMasteryEmblems", /^Assets\/Mastery\/Weapon_Mastery\/Emblems\//],
    ["weaponMasteryMedals", /^Assets\/Mastery\/Weapon_Mastery\/Medals\//],
    ["survivalEmblems", /^Assets\/Mastery\/Survival_Mastery\/Emblems\//],
    ["survivalNameplates", /^Assets\/Mastery\/Survival_Mastery\/Nameplates\//],
  ];
  const index = Object.fromEntries(groups.map(([g]) => [g, {}]));
  for (const r of results) {
    if (r.kind !== "image") continue;
    const group = groups.find(([, re]) => re.test(r.source_path));
    if (!group) continue;
    const stem = posix.basename(r.source_path).replace(/\.[^.]+$/, "");
    index[group[0]][stem] = [r.local_path, r.width, r.height];
  }
  return index;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
