import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const TOKENS_PATH = join(WEB_ROOT, "src", "ui", "tokens.css");
const COMPOSITION_CSS = join(WEB_ROOT, "src", "ui", "compositions", "compositions.module.css");
const STAGE_COMPONENT = join(
  WEB_ROOT,
  "src",
  "ui",
  "compositions",
  "WeaponVisualStage.tsx",
);

describe("weapon inspection stage semantic surface (corrective 2-1)", () => {
  it("defines a dedicated --color-weapon-stage semantic role in both themes", () => {
    const css = readFileSync(TOKENS_PATH, "utf8");
    for (const theme of ['[data-theme="dark"]', '[data-theme="light"]']) {
      const block = css.slice(css.indexOf(theme));
      expect(block).toMatch(/--color-weapon-stage\s*:/);
      expect(block).toMatch(/--color-weapon-stage-border\s*:/);
    }
  });

  it("light weapon stage is a distinctly darker inspection field than page surface", () => {
    const css = readFileSync(TOKENS_PATH, "utf8");
    const darkBlock = css.slice(css.indexOf('[data-theme="dark"]'));
    const lightBlock = css.slice(css.indexOf('[data-theme="light"]'));

    const stageDark = /--color-weapon-stage\s*:\s*(#[0-9a-f]{6})/i.exec(darkBlock)?.[1];
    const stageLight = /--color-weapon-stage\s*:\s*(#[0-9a-f]{6})/i.exec(lightBlock)?.[1];
    const canvasLight = /--color-canvas\s*:\s*(#[0-9a-f]{6})/i.exec(lightBlock)?.[1];
    const surfaceLight = /--color-surface\s*:\s*(#[0-9a-f]{6})/i.exec(lightBlock)?.[1];

    expect(stageDark).toBeTruthy();
    expect(stageLight).toBeTruthy();

    const luminance = (hex: string) => {
      const r = parseInt(hex.slice(1, 3), 16) / 255;
      const g = parseInt(hex.slice(3, 5), 16) / 255;
      const b = parseInt(hex.slice(5, 7), 16) / 255;
      const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };

    // The stage must be clearly distinct from BOTH light canvas and surface:
    // a near-black inspection field (relative luminance difference > 0.35)
    expect(luminance(canvasLight!) - luminance(stageLight!)).toBeGreaterThan(0.35);
    expect(luminance(surfaceLight!) - luminance(stageLight!)).toBeGreaterThan(0.35);
    // and the light stage must remain a dark field like the dark theme stage
    expect(luminance(stageLight!)).toBeLessThan(0.1);
  });

  it("the weapon stage consumes the semantic role (no raw colors, no old surface reuse)", () => {
    const css = readFileSync(COMPOSITION_CSS, "utf8");
    expect(css).toMatch(/\.visualStage\s*\{[^}]*background:\s*var\(--color-weapon-stage\)/);
    expect(css).toMatch(
      /\.visualStage\s*\{[^}]*border[^}]*var\(--color-weapon-stage-border\)/,
    );
  });

  it("never recolors or filters the official weapon asset", () => {
    const component = readFileSync(STAGE_COMPONENT, "utf8");
    expect(component).not.toMatch(/filter\s*[:=]/);
    const css = readFileSync(COMPOSITION_CSS, "utf8");
    // no filter/invert/opacity tricks applied to the official render
    const renderBlock = /\.weaponRender\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(renderBlock).not.toMatch(/filter/);
    expect(renderBlock).not.toMatch(/invert/);
    expect(renderBlock).not.toMatch(/opacity/);
    // containment contract unchanged
    expect(renderBlock).toMatch(/object-fit:\s*contain/);
  });

  it("weapon-stage tokens stay governed: no raw hex outside tokens.css", () => {
    const files = [COMPOSITION_CSS, STAGE_COMPONENT];
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      expect(content.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    }
    expect(existsSync(TOKENS_PATH)).toBe(true);
  });
});
