import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const SRC = join(WEB_ROOT, "src");
const DENSE = join(SRC, "ui", "statistics", "DenseStatisticsView.tsx");
const WEAPON = join(SRC, "ui", "statistics", "DenseWeaponTable.tsx");
const ATTACHMENT = join(SRC, "ui", "statistics", "DenseAttachmentTable.tsx");
const COMPARISON = join(SRC, "ui", "statistics", "ComparisonMatrix.tsx");
const PLACEMENT = join(SRC, "ui", "statistics", "RecentPlacementChart.tsx");
const STATS_CSS = join(SRC, "ui", "statistics", "statistics.module.css");
const SHELL = join(SRC, "ui", "navigation", "AppShell.tsx");
const SHELL_CSS = join(SRC, "ui", "navigation", "navigation.module.css");

function source(path: string): string {
  return readFileSync(path, "utf8");
}

describe("P18 dense statistics / shared-shell anti-slop contract", () => {
  it("keeps dense analysis explicitly secondary while preserving every functional analytical surface", () => {
    const dense = source(DENSE);

    expect(dense).toContain('data-p18-role="dense-secondary"');
    expect(dense).toContain("<AnalysisContextStrip");
    expect(dense).toContain("<RecentPlacementChart");
    expect(dense).toContain("<DenseWeaponTable");
    expect(dense).toContain("<DenseAttachmentTable");
    expect(dense).toContain("<ComparisonMatrix");
    expect(dense).not.toContain("Dense statistics layer");
  });

  it("removes implementation-English eyebrow copy from the Korean dense experience", () => {
    const visibleSources = [
      source(DENSE),
      source(WEAPON),
      source(ATTACHMENT),
      source(COMPARISON),
      source(PLACEMENT),
    ].join("\n");

    for (const copy of [
      "Dense statistics layer",
      "Weapon sample",
      "Attachment sample",
      "Recent sample",
      "Observed distribution",
      ">Comparison<",
    ]) {
      expect(visibleSources).not.toContain(copy);
    }
  });

  it("uses divider-led dense context/charts instead of repeated boxed dashboard tiles", () => {
    const css = source(STATS_CSS);

    expect(css).toMatch(/\.contextDisclosure\s*\{[^}]*border-block:/s);
    expect(css).not.toMatch(/\.context\s*\{[^}]*border:\s*1px/s);
    expect(css).toMatch(/\.contextItem\s*\{[^}]*background:\s*transparent/s);

    expect(css).toMatch(/\.chartFrame\s*\{[^}]*border-block:/s);
    expect(css).not.toMatch(/\.chartFrame\s*\{[^}]*border:\s*1px/s);
    expect(css).toMatch(/\.chartFrame\s*\{[^}]*background:\s*transparent/s);

    expect(css).toMatch(/\.distribution\s*\{[^}]*border-block:/s);
    expect(css).not.toMatch(/\.distribution\s*\{[^}]*border:\s*1px/s);
    expect(css).toMatch(/\.distribution\s*\{[^}]*background:\s*transparent/s);
  });

  it("keeps the shared shell product-first instead of tagline/glassmorphism chrome", () => {
    const shell = source(SHELL);
    const css = source(SHELL_CSS);

    expect(shell).toContain('data-p18-role="shared-shell"');
    expect(shell).not.toContain("Telemetry analytics");
    expect(shell).not.toContain("brandTag");
    expect(css).not.toContain("backdrop-filter");
    expect(css).toMatch(/\.topbar\s*\{[^}]*background:\s*var\(--color-canvas\)/s);
  });

  it("retains the single shared Detailed Statistics navigation entry", () => {
    const shell = source(SHELL);

    expect(shell.match(/label: "상세 통계"/g)?.length ?? 0).toBe(1);
    expect(shell).toContain('suffix: "/statistics"');
  });
});
