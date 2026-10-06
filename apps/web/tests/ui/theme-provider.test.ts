/**
 * @vitest-environment jsdom
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { THEME_INIT_SCRIPT } from "../../src/ui/theme";

const WEB_ROOT = join(__dirname, "..", "..");
const PROVIDER_PATH = join(WEB_ROOT, "src", "ui", "providers.tsx");
const LAYOUT_PATH = join(WEB_ROOT, "src", "app", "[locale]", "layout.tsx");
const GLOBAL_CSS_PATH = join(WEB_ROOT, "src", "ui", "global.css");

afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  vi.unstubAllGlobals();
});

describe("root UI/theme provider contract", () => {
  it("materializes the project provider and Next root layout", () => {
    expect(existsSync(PROVIDER_PATH)).toBe(true);
    expect(existsSync(LAYOUT_PATH)).toBe(true);
  });

  it("keeps Astryx imports inside the UI boundary and applies product CSS after the Astryx baseline", () => {
    expect(existsSync(PROVIDER_PATH)).toBe(true);
    expect(existsSync(LAYOUT_PATH)).toBe(true);
    expect(existsSync(GLOBAL_CSS_PATH)).toBe(true);
    const provider = readFileSync(PROVIDER_PATH, "utf8");
    const layout = readFileSync(LAYOUT_PATH, "utf8");
    const globalCss = readFileSync(GLOBAL_CSS_PATH, "utf8");

    expect(provider).toContain('from "@astryxdesign/core/theme"');
    expect(provider).toContain('from "@astryxdesign/theme-neutral/built"');
    expect(provider).not.toMatch(/localStorage|sessionStorage/);

    expect(layout).toContain('import "@/ui/global.css"');
    expect(layout).not.toMatch(/@astryxdesign\//);
    const reset = globalCss.indexOf('@astryxdesign/core/reset.css');
    const core = globalCss.indexOf('@astryxdesign/core/astryx.css');
    const neutral = globalCss.indexOf('@astryxdesign/theme-neutral/theme.css');
    const tokens = globalCss.indexOf('./tokens.css');
    const typography = globalCss.indexOf('./typography.css');
    expect(reset).toBeGreaterThanOrEqual(0);
    expect(core).toBeGreaterThan(reset);
    expect(neutral).toBeGreaterThan(core);
    expect(tokens).toBeGreaterThan(neutral);
    expect(typography).toBeGreaterThan(tokens);
    expect(layout).toContain("THEME_INIT_SCRIPT");
    expect(layout).not.toMatch(/localStorage|sessionStorage/);
  });

  it("initial theme script follows system light preference when no deterministic override exists", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({ matches: true }),
    );

    window.eval(THEME_INIT_SCRIPT);
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("initial theme script preserves a deterministic dark/light override", () => {
    document.documentElement.dataset.theme = "dark";
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({ matches: true }),
    );

    window.eval(THEME_INIT_SCRIPT);
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
