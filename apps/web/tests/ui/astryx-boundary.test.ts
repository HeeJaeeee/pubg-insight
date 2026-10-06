/**
 * @vitest-environment jsdom
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const SRC = join(WEB_ROOT, "src");

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walk(full));
      continue;
    }
    if (/\.(tsx?|jsx?)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

const UI_BOUNDARY = join(SRC, "ui");

describe("Astryx boundary governance", () => {
  it("direct @astryxdesign imports exist only below apps/web/src/ui/", () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      if (file.startsWith(UI_BOUNDARY)) continue;
      const content = readFileSync(file, "utf8");
      if (/@astryxdesign\//.test(content)) {
        offenders.push(relative(WEB_ROOT, file));
      }
    }
    expect(offenders, `Astryx imported outside ui/: ${offenders.join(", ")}`).toEqual([]);
  });

  it("feature code imports primitives through the project ui boundary", () => {
    const appDir = join(SRC, "app");
    if (!statSync(appDir).isDirectory()) return;
    for (const file of walk(appDir)) {
      const content = readFileSync(file, "utf8");
      if (/@astryxdesign\//.test(content)) {
        throw new Error(`app/ file imports Astryx directly: ${file}`);
      }
    }
  });
});
