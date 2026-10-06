#!/usr/bin/env node
/**
 * Alignment check: draws REAL captured routes/landings/kills (lab/fixtures/combat) over the
 * official map image using the same scaling as CombatMap (x / worldSize × width). Writes a
 * ≤1200px PNG per match and prints how many route points fall on "water-dark" pixels.
 */
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const sharp = createRequire(createRequire(join(process.cwd(), "package.json")).resolve("next"))("sharp");
const [outDir = "E:/Dev/_logs"] = process.argv.slice(2);
const index = JSON.parse(readFileSync("src/v2/assets/asset-index.generated.json", "utf8"));
const STEM = { Baltic_Main: "Erangel", Erangel_Main: "Erangel", Desert_Main: "Miramar", Savage_Main: "Sanhok", DihorOtok_Main: "Vikendi", Tiger_Main: "Taego", Kiki_Main: "Deston", Neon_Main: "Rondo", Summerland_Main: "Karakin", Chimera_Main: "Paramo" };
const WORLD = { Erangel: 816000, Miramar: 816000, Taego: 816000, Vikendi: 816000, Deston: 816000, Rondo: 816000, Sanhok: 408000, Paramo: 306000, Karakin: 204000 };
const dir = "src/v2/lab/fixtures/combat";
const SIZE = 1200;
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const { replay } = JSON.parse(readFileSync(join(dir, f), "utf8"));
  const stem = STEM[replay.map_name];
  const art = index.maps[`${stem}_Main_No_Text_Low_Res`];
  const k = SIZE / WORLD[stem];
  const base = sharp(join("public", art[0].replace(/^\//, ""))).resize(SIZE, SIZE, { fit: "fill" });
  const raw = await base.clone().raw().toBuffer({ resolveWithObject: true });
  let onDark = 0;
  let total = 0;
  const paths = [];
  for (const p of replay.players) {
    const pts = (p.route ?? []).map((r) => [r.x * k, r.y * k]);
    for (const [x, y] of pts) {
      const i = (Math.min(SIZE - 1, Math.max(0, Math.round(y))) * SIZE + Math.min(SIZE - 1, Math.max(0, Math.round(x)))) * raw.info.channels;
      const [r, g, b] = [raw.data[i], raw.data[i + 1], raw.data[i + 2]];
      total++;
      // map water is saturated blue-ish; count points on clearly blue pixels
      if (b > r + 25 && b > g + 5) onDark++;
    }
    const me = p.account_id === replay.account_id;
    if (pts.length > 1) paths.push(`<polyline points="${pts.map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="${me ? "#ffd400" : "#ff3b3b"}" stroke-width="${me ? 4 : 1.2}" opacity="${me ? 1 : 0.55}"/>`);
    if (p.landing) paths.push(`<circle cx="${p.landing.x * k}" cy="${p.landing.y * k}" r="${me ? 8 : 3}" fill="#35e07a"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">${paths.join("")}</svg>`;
  const out = join(outDir, `align-${f.replace(".json", "")}.png`);
  await base.composite([{ input: Buffer.from(svg) }]).png().toFile(out);
  console.log(`${replay.map_name} ${f.slice(0, 8)} route points on water-coloured pixels: ${onDark}/${total} (${((onDark / total) * 100).toFixed(1)}%) -> ${out}`);
}
