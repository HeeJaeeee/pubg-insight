import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Set OG_PREVIEW_DIR to keep the rendered PNGs for a visual check (tofu, clipping). */
export async function renderPng(name: string, response: Response): Promise<Buffer> {
  const png = Buffer.from(await response.arrayBuffer());
  const dir = process.env.OG_PREVIEW_DIR;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${name}.png`), png);
  }
  return png;
}
