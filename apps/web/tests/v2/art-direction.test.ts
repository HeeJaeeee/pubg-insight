/**
 * v2 Art Direction static gates (ADR 0003 §4). These replace — for src/v2 only —
 * the legacy P2/P18 restriction scans with the positive v2 rules.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const WEB = join(__dirname, "..", "..");
const V2 = join(WEB, "src", "v2");
const TOKENS = readFileSync(join(V2, "foundation", "tokens.css"), "utf8");

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((e) => entry.endsWith(e))) out.push(full);
  }
  return out;
}

function token(name: string): string {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(TOKENS);
  if (!match) throw new Error(`token ${name} missing`);
  return match[1]!;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("v2 palette", () => {
  it("defines every ART_DIRECTION §3 role", () => {
    for (const role of ["void", "canvas", "steel-1", "steel-2", "steel-3", "ink", "ink-2", "ink-3", "signal", "win", "top10", "zone", "danger"]) {
      expect(TOKENS, role).toMatch(new RegExp(`--v2-${role}:`));
    }
  });

  it("keeps text roles at or above WCAG AA on canvas and raised steel", () => {
    for (const bg of ["--v2-canvas", "--v2-steel-1", "--v2-steel-2"]) {
      expect(contrast(token("--v2-ink"), token(bg)), `ink on ${bg}`).toBeGreaterThanOrEqual(7);
      expect(contrast(token("--v2-ink-2"), token(bg)), `ink-2 on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token("--v2-ink-3"), token(bg)), `ink-3 on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(token("--v2-signal-ink"), token("--v2-signal"))).toBeGreaterThanOrEqual(7);
    expect(contrast(token("--v2-signal"), token("--v2-canvas"))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("v2 stylesheet governance", () => {
  const cssFiles = walk(V2, [".css"]).filter((f) => !f.endsWith("tokens.css") && !f.endsWith("pretendard.css"));

  it("uses tokens for every color (raw hex only allowed as mask alpha)", () => {
    const offenders: string[] = [];
    for (const file of cssFiles) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (/#[0-9a-fA-F]{3,8}\b/.test(line) && !/mask-image/.test(line)) offenders.push(`${relative(WEB, file)}:${i + 1}`);
        });
    }
    expect(offenders).toEqual([]);
  });

  it("never lifts on hover and only zooms imagery (≤ 1.06 relative) — no card-scale hover", () => {
    const offenders: string[] = [];
    for (const file of cssFiles) {
      const css = readFileSync(file, "utf8");
      for (const match of css.matchAll(/([^{}]*:hover[^{]*)\{([^}]*)\}/g)) {
        const [, selector, body] = match;
        // a lift is a negative Y offset: translateY(-…) or the 2nd value of `translate`
        if (/translateY\(-|translate:\s*\S+\s+-\d/.test(body!)) offenders.push(`${relative(WEB, file)} lift: ${selector!.trim()}`);
        if (/(?:^|[\s;])(?:scale:|transform:\s*scale)/.test(body!) && !/\bimg\b/.test(selector!)) {
          offenders.push(`${relative(WEB, file)} non-image hover scale: ${selector!.trim()}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("uses only the v2 radius scale (0 / 2px / 6px / 50% dots)", () => {
    const offenders: string[] = [];
    for (const file of cssFiles) {
      for (const m of readFileSync(file, "utf8").matchAll(/border-radius:\s*([^;]+);/g)) {
        if (!/^(0|var\(--v2-radius-[012]\)|50%)$/.test(m[1]!.trim())) offenders.push(`${relative(WEB, file)}: ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("does not loop decorative animation", () => {
    for (const file of cssFiles) {
      expect(readFileSync(file, "utf8"), relative(WEB, file)).not.toMatch(/animation[^;]*infinite/);
    }
  });
});

describe("v2 brand, licensing, and lab boundaries", () => {
  it("vendors fonts with their OFL licenses", () => {
    expect(existsSync(join(V2, "fonts", "BarlowCondensed-LICENSE.txt"))).toBe(true);
    expect(existsSync(join(WEB, "public", "fonts", "pretendard", "LICENSE.txt"))).toBe(true);
    expect(readFileSync(join(V2, "fonts", "BarlowCondensed-LICENSE.txt"), "utf8")).toMatch(/SIL Open Font License/);
    const nanum = join(V2, "fonts", "nanum-square-neo");
    expect(readFileSync(join(nanum, "LICENSE.txt"), "utf8")).toMatch(/NAVER Corporation[\s\S]*SIL OPEN FONT LICENSE/);
    for (const face of ["aLt", "bRg", "cBd", "dEb", "eHv"]) {
      expect(existsSync(join(nanum, `NanumSquareNeoTTF-${face}.woff2`))).toBe(true);
    }
  });

  it("never renders the official PUBG logo or team art (ART_DIRECTION §9)", () => {
    for (const file of walk(join(WEB, "src"), [".ts", ".tsx", ".css"])) {
      expect(readFileSync(file, "utf8"), relative(WEB, file)).not.toMatch(/PUBG_(Logo|Icon)_|\/Teams\//);
    }
  });

  it("gates /lab behind a production switch", () => {
    const layout = readFileSync(join(WEB, "src", "app", "[locale]", "lab", "layout.tsx"), "utf8");
    expect(layout).toMatch(/process\.env\.NODE_ENV === "production"/);
    expect(layout).toMatch(/PUBG_INSIGHT_LAB/);
    expect(layout).toMatch(/notFound\(\)/);
  });

  it("keeps lab fixtures out of product routes", () => {
    const productFiles = walk(join(WEB, "src"), [".ts", ".tsx"]).filter(
      (f) => !f.includes(join("src", "app", "[locale]", "lab")) && !f.includes(join("src", "v2", "lab")),
    );
    for (const file of productFiles) {
      expect(readFileSync(file, "utf8"), relative(WEB, file)).not.toMatch(/v2\/lab\//);
    }
  });
});
