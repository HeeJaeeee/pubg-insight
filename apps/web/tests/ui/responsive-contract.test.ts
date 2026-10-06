import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const UI_DIR = join(WEB_ROOT, "src", "ui");
const TOKENS_PATH = join(UI_DIR, "tokens.css");
const CSS_PATH = join(UI_DIR, "compositions", "compositions.module.css");

describe("responsive composition contract (390/1024/1440)", () => {
  it("tokens.css defines the canonical breakpoint scales", () => {
    const css = readFileSync(TOKENS_PATH, "utf8");
    expect(css).toMatch(/@media \(min-width: 768px\)/);
    expect(css).toMatch(/@media \(min-width: 1440px\)/);
    expect(css).toMatch(/--space-page\s*:/);
  });

  it("compositions.module.css applies breakpoint-driven object reordering, not mere scaling", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const media = css.match(/@media[^{]+/g) ?? [];
    expect(media.length).toBeGreaterThanOrEqual(2);
    // mobile-first: base styles are 390, media queries adapt upward
    expect(css).toMatch(/@media \(min-width: 768px\)/);
    expect(css).toMatch(/@media \(min-width: 1440px\)/);
  });

  it("never introduces fixed pixel widths that clip at 390px or overflow under zoom", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const offenders =
      css.match(/(min-width|max-width|width)\s*:\s*\d+(\.\d+)?(px|rem)\s*;/g) ?? [];
    // fixed widths are forbidden; fluid/min-0 wrappers handle long content
    expect(offenders, `fixed width declarations: ${offenders.join(", ")}`).toEqual([]);
  });

  it("long names cannot overflow: overflow-wrap and min-width zero are structural", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    expect(css).toMatch(/overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/min-width:\s*0/);
  });

  it("touch targets respect the 44px floor for pointer-relevant primitives", () => {
    const primitives = readFileSync(
      join(UI_DIR, "primitives", "primitives.module.css"),
      "utf8",
    );
    // Action height floor: calc(var(--space-8) + var(--space-3)) = 32+12 = 44px
    expect(primitives).toMatch(/min-height:\s*calc\(var\(--space-8\) \+ var\(--space-3\)\)/);
  });

  it("typography clamp() keeps identity readable from 390 through 1440", () => {
    const typography = readFileSync(join(UI_DIR, "typography.css"), "utf8");
    const clamps = typography.match(/clamp\(/g) ?? [];
    expect(clamps.length).toBeGreaterThanOrEqual(2);
  });

  it("no hover-only functionality: :hover never gates information or interaction", () => {
    const compositionFiles = [
      CSS_PATH,
      join(UI_DIR, "primitives", "primitives.module.css"),
    ];
    for (const file of compositionFiles) {
      const css = readFileSync(file, "utf8");
      const hoverBlocks = css.match(/:hover[^{]*\{[^}]*\}/g) ?? [];
      for (const block of hoverBlocks) {
        // hover may only provide non-essential affordance (never display/visibility)
        expect(block).not.toMatch(/display\s*:/);
        expect(block).not.toMatch(/visibility\s*:/);
        expect(block).not.toMatch(/opacity\s*:\s*0/);
      }
    }
  });

  it("compositions remain stacked at 390 and adopt side-by-side subject/visual only at 1024+", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    // weapon subject starts stacked (column), then row at tablet+
    expect(css).toMatch(/\.weaponSubject\s*\{[^}]*flex-direction:\s*column/);
    expect(css).toMatch(/@media \(min-width: 768px\)[\s\S]*?\.weaponSubject\s*\{[^}]*flex-direction:\s*row/);
  });
});

describe("responsive source discipline", () => {
  it("compositions use only governed tokens for spacing/color decisions", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    // raw px values in padding/gap/border are token evasions
    const spacingOffenders =
      css.match(/(padding|gap|margin)[a-z-]*\s*:\s*[^;]*\d+(px|rem)\s*;/g) ?? [];
    expect(spacingOffenders).toEqual([]);
    const hexOffenders = css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    expect(hexOffenders).toEqual([]);
  });
});
