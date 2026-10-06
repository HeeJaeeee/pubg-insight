#!/usr/bin/env node
/**
 * Writes size-capped previews (longest side ≤ 1400px, tall pages split into ≤ 1400px slices)
 * so screenshots can be reviewed without exceeding image-tool dimension limits.
 * Usage: node scripts/v2-preview.mjs <outDir> <png...>
 */
import { mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { createRequire } from "node:module";

const sharp = createRequire(createRequire(join(process.cwd(), "package.json")).resolve("next"))("sharp");
const [outDir, ...files] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const MAX = 1400;
for (const file of files) {
  const meta = await sharp(file).metadata();
  const scale = Math.min(1, MAX / meta.width);
  const width = Math.round(meta.width * scale);
  const sliceSrc = Math.floor(MAX / scale);
  for (let top = 0, i = 0; top < meta.height; top += sliceSrc, i++) {
    const h = Math.min(sliceSrc, meta.height - top);
    const out = join(outDir, `${basename(file, ".png")}-${i}.png`);
    await sharp(file).extract({ left: 0, top, width: meta.width, height: h }).resize({ width }).png().toFile(out);
    console.log(out);
  }
}
