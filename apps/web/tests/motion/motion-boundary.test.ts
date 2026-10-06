import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const SRC = join(WEB_ROOT, "src");
const MOTION_BOUNDARY = join(SRC, "motion");
const MOTION_INDEX = join(MOTION_BOUNDARY, "index.ts");

function walk(dir: string): string[] {
  const files: string[] = [];
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walk(full));
      continue;
    }
    if (/\.(tsx?|jsx?)$/.test(entry)) files.push(full);
  }
  return files;
}

// ADR 0003 §3: the boundary also owns GSAP (gsap, gsap/*, @gsap/*).
const DIRECT_MOTION_IMPORT = /(?:from\s+["'](?:motion|gsap|@gsap\/[^"'/]+)(?:\/[^"']*)?["']|import\s+["'](?:motion|gsap|@gsap\/[^"'/]+)(?:\/[^"']*)?["']|require\(["'](?:motion|gsap|@gsap\/[^"'/]+)(?:\/[^"']*)?["']\))/;

describe("Motion boundary governance", () => {
  it("materializes a project-owned motion import boundary", () => {
    expect(existsSync(MOTION_INDEX), "apps/web/src/motion/index.ts must exist").toBe(true);
  });

  it("direct motion package imports exist only below apps/web/src/motion/", () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      if (file.startsWith(MOTION_BOUNDARY)) continue;
      const content = readFileSync(file, "utf8");
      if (DIRECT_MOTION_IMPORT.test(content)) offenders.push(relative(WEB_ROOT, file));
    }
    expect(offenders, `Motion imported outside motion/: ${offenders.join(", ")}`).toEqual([]);
  });
});
