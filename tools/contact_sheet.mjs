#!/usr/bin/env node
// Dev-only: renders rich weapon renders into a labelled 10%-grid contact sheet for anchor authoring.
// Usage: node tools/contact_sheet.mjs <out.png> <slug...>
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "apps", "web");
const sharp = createRequire(createRequire(join(WEB, "package.json")).resolve("next"))("sharp");
const [out, ...slugs] = process.argv.slice(2);
const W = 480, H = 329, COLS = 3;
const rows = Math.ceil(slugs.length / COLS);
const grid = [];
for (let i = 1; i < 10; i++) {
  grid.push(`<line x1="${(W * i) / 10}" y1="0" x2="${(W * i) / 10}" y2="${H}" stroke="#f2c230" stroke-opacity="${i === 5 ? 0.6 : 0.25}"/>`);
  grid.push(`<line x1="0" y1="${(H * i) / 10}" x2="${W}" y2="${(H * i) / 10}" stroke="#f2c230" stroke-opacity="${i === 5 ? 0.6 : 0.25}"/>`);
}
const tiles = await Promise.all(
  slugs.map(async (slug, i) => {
    const img = await sharp(join(WEB, "public/assets/weapons/rich", `${slug}.webp`)).resize(W, H).toBuffer();
    const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${grid.join("")}<text x="8" y="22" font-size="18" font-family="Arial" fill="#fff">${slug}</text></svg>`);
    const tile = await sharp({ create: { width: W, height: H, channels: 4, background: "#3a3f44" } })
      .composite([{ input: img }, { input: overlay }])
      .png()
      .toBuffer();
    return { input: tile, left: (i % COLS) * W, top: Math.floor(i / COLS) * H };
  }),
);
await sharp({ create: { width: W * COLS, height: H * rows, channels: 4, background: "#000" } }).composite(tiles).png().toFile(out);
console.log(out);
