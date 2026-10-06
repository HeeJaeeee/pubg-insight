import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const UI_DIR = join(WEB_ROOT, "src", "ui");
const TOKENS_PATH = join(UI_DIR, "tokens.css");
const TYPOGRAPHY_PATH = join(UI_DIR, "typography.css");
const THEME_PATH = join(UI_DIR, "theme.ts");

const REQUIRED_SEMANTIC_ROLES = [
  "canvas",
  "surface",
  "surface-strong",
  "text",
  "text-muted",
  "divider",
  "accent",
  "positive",
  "warning",
  "danger",
  "focus",
] as const;

const REQUIRED_SPACING_TOKENS = [
  "--space-1",
  "--space-2",
  "--space-3",
  "--space-4",
  "--space-6",
  "--space-8",
  "--space-page",
] as const;

const REQUIRED_RADIUS_TOKENS = ["--radius-none", "--radius-sm", "--radius-md"] as const;
const REQUIRED_SHADOW_TOKENS = ["--shadow-raised", "--shadow-overlay"] as const;

describe("token contract files", () => {
  it("tokens.css, typography.css, and theme.ts exist", () => {
    expect(existsSync(TOKENS_PATH), "apps/web/src/ui/tokens.css must exist").toBe(true);
    expect(existsSync(TYPOGRAPHY_PATH), "apps/web/src/ui/typography.css must exist").toBe(true);
    expect(existsSync(THEME_PATH), "apps/web/src/ui/theme.ts must exist").toBe(true);
  });
});

describe("semantic token governance", () => {
  it("defines every frozen semantic role for both themes", () => {
    expect(existsSync(TOKENS_PATH)).toBe(true);
    const css = readFileSync(TOKENS_PATH, "utf8");
    for (const role of REQUIRED_SEMANTIC_ROLES) {
      expect(
        css,
        `semantic role --color-${role} must be defined in tokens.css`,
      ).toMatch(new RegExp(`--color-${role}\\s*:`));
    }
    expect(css).toMatch(/\[data-theme="dark"\]/);
    expect(css).toMatch(/\[data-theme="light"\]/);
  });

  it("keeps governed semantic colors defined in system mode when data-theme is absent", () => {
    const css = readFileSync(TOKENS_PATH, "utf8");
    const darkFallback =
      /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{[\s\S]*?:root:not\(\[data-theme\]\)\s*\{([\s\S]*?)\}\s*\}/.exec(css)?.[1] ?? "";
    const lightFallback =
      /@media\s*\(prefers-color-scheme:\s*light\)\s*\{[\s\S]*?:root:not\(\[data-theme\]\)\s*\{([\s\S]*?)\}\s*\}/.exec(css)?.[1] ?? "";

    for (const role of REQUIRED_SEMANTIC_ROLES) {
      expect(darkFallback, `system dark fallback must define --color-${role}`).toMatch(
        new RegExp(`--color-${role}\\s*:`),
      );
      expect(lightFallback, `system light fallback must define --color-${role}`).toMatch(
        new RegExp(`--color-${role}\\s*:`),
      );
    }

    for (const token of ["--color-weapon-stage", "--color-weapon-stage-border"]) {
      expect(darkFallback, `system dark fallback must define ${token}`).toMatch(
        new RegExp(`${token}\\s*:`),
      );
      expect(lightFallback, `system light fallback must define ${token}`).toMatch(
        new RegExp(`${token}\\s*:`),
      );
    }
  });

  it("names roles by meaning, not by color name", () => {
    expect(existsSync(TOKENS_PATH)).toBe(true);
    const css = readFileSync(TOKENS_PATH, "utf8");
    const forbidden = /--color-(red|blue|green|yellow|amber|gold|gray|grey|white|black|purple|orange|pink)\b/;
    const offenders = forbidden.exec(css);
    expect(offenders, `color-named token found: ${offenders?.[0]}`).toBeNull();
  });

  it("defines the frozen spacing, radius, and shadow scales", () => {
    expect(existsSync(TOKENS_PATH)).toBe(true);
    const css = readFileSync(TOKENS_PATH, "utf8");
    for (const token of REQUIRED_SPACING_TOKENS) {
      expect(css).toMatch(new RegExp(`${token}\\s*:`));
    }
    for (const token of REQUIRED_RADIUS_TOKENS) {
      expect(css).toMatch(new RegExp(`${token}\\s*:`));
    }
    for (const token of REQUIRED_SHADOW_TOKENS) {
      expect(css).toMatch(new RegExp(`${token}\\s*:`));
    }
  });

  it("non-neutral roles map to the PUBG evidence palette only", () => {
    expect(existsSync(TOKENS_PATH)).toBe(true);
    const css = readFileSync(TOKENS_PATH, "utf8");
    // PUBG selection yellow (accent) must be present in dark theme.
    expect(css).toMatch(/--color-accent\s*:\s*#f5c518/i);
    // Danger must be a red-family value in both themes (hue 0-15).
    const dangerValues = [...css.matchAll(/--color-danger\s*:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1]);
    expect(dangerValues.length).toBeGreaterThanOrEqual(2);
    for (const value of dangerValues) {
      const r = parseInt(value.slice(1, 3), 16);
      const g = parseInt(value.slice(3, 5), 16);
      const b = parseInt(value.slice(5, 7), 16);
      expect(r).toBeGreaterThan(g);
      expect(r).toBeGreaterThan(b);
      expect(r - Math.max(g, b)).toBeGreaterThanOrEqual(40);
    }
  });
});

describe("typography contract", () => {
  it("defines frozen type roles with tabular numerals for metrics", () => {
    expect(existsSync(TYPOGRAPHY_PATH)).toBe(true);
    const css = readFileSync(TYPOGRAPHY_PATH, "utf8");
    for (const role of ["--font-ui", "--font-numeric", "--type-display", "--type-title", "--type-body", "--type-label", "--type-micro"]) {
      expect(css).toMatch(new RegExp(`${role}\\s*:`));
    }
    expect(css).toMatch(/tabular-nums/);
    expect(css).toMatch(/clamp\(/);
  });
});

describe("production color governance outside token files", () => {
  it("token files are the only UI sources allowed to declare raw hex colors", () => {
    const uiSrc = join(WEB_ROOT, "src", "ui");
    if (!existsSync(uiSrc)) return;
    const tokenFiles = new Set(["tokens.css", "typography.css"]);

    const offenders: string[] = [];
    const walk = (dir: string) => {
      const { readdirSync, statSync } = require("node:fs") as typeof import("node:fs");
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(css|tsx?|jsx?)$/.test(entry)) continue;
        if (tokenFiles.has(entry)) continue;
        const content = readFileSync(full, "utf8");
        const hexMatches = content.match(/#[0-9a-fA-F]{3,8}\b/g);
        if (hexMatches) {
          offenders.push(`${full}: ${hexMatches.slice(0, 3).join(", ")}`);
        }
      }
    };
    walk(uiSrc);
    expect(offenders, `raw hex colors outside token files:\n${offenders.join("\n")}`).toEqual([]);
  });
});
