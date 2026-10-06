import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const UI_DIR = join(WEB_ROOT, "src", "ui");

describe("Phase 8 Responsive & Reflow Hardening Contract (P8-02-01 RED)", () => {
  describe("Touch Targets (>= 44px floor)", () => {
    it("statistics.module.css action buttons, entry links, and back links satisfy the 44px touch target floor", () => {
      const css = readFileSync(join(UI_DIR, "statistics", "statistics.module.css"), "utf8");
      // Must not be the unhardened 2.25rem (36px); must satisfy 44px minimum touch target
      expect(css).not.toMatch(/min-height:\s*2\.25rem/);
      expect(css).toMatch(/min-height:\s*(calc\(var\(--space-8\) \+ var\(--space-3\)\)|2\.75rem|44px)/);
    });

    it("PlayerSearchForm inputs and selects satisfy the 44px touch target floor", () => {
      const code = readFileSync(join(UI_DIR, "product", "PlayerSearchForm.tsx"), "utf8");
      // Must not contain 40px fixed heights on interactive form controls
      expect(code).not.toMatch(/height:\s*["']40px["']/);
      expect(code).toMatch(/minHeight:\s*["']44px["']/);
    });

    it("SavedComparisonActions interactive inputs and buttons satisfy the 44px floor", () => {
      const code = readFileSync(join(UI_DIR, "statistics", "SavedComparisonActions.tsx"), "utf8");
      // Must not use sub-44px heights like 36px or 40px
      expect(code).not.toMatch(/minHeight:\s*["']36px["']/);
      expect(code).not.toMatch(/minHeight:\s*["']40px["']/);
      expect(code).toMatch(/minHeight:\s*["']44px["']/);
    });
  });

  describe("Dense Table Containment & Keyboard Scrollability", () => {
    it("DenseWeaponTable tableWrap is keyboard accessible with role='region', tabIndex=0, and aria-label", () => {
      const code = readFileSync(join(UI_DIR, "statistics", "DenseWeaponTable.tsx"), "utf8");
      expect(code).toMatch(/className=\{styles\.tableWrap\}\s+role="region"\s+tabIndex=\{0\}\s+aria-label=/);
    });

    it("DenseAttachmentTable tableWrap is keyboard accessible with role='region', tabIndex=0, and aria-label", () => {
      const code = readFileSync(join(UI_DIR, "statistics", "DenseAttachmentTable.tsx"), "utf8");
      expect(code).toMatch(/className=\{styles\.tableWrap\}\s+role="region"\s+tabIndex=\{0\}\s+aria-label=/);
    });

    it("ComparisonMatrix tableWrap is keyboard accessible with role='region', tabIndex=0, and aria-label", () => {
      const code = readFileSync(join(UI_DIR, "statistics", "ComparisonMatrix.tsx"), "utf8");
      expect(code).toMatch(/className=\{styles\.tableWrap\}\s+role="region"\s+tabIndex=\{0\}\s+aria-label=/);
    });

    it("RecentPlacementChart tableWrap is keyboard accessible with role='region', tabIndex=0, and aria-label", () => {
      const code = readFileSync(join(UI_DIR, "statistics", "RecentPlacementChart.tsx"), "utf8");
      expect(code).toMatch(/className=\{styles\.tableWrap\}\s+role="region"\s+tabIndex=\{0\}\s+aria-label=/);
    });
  });

  describe("Flex Wrapping & 200% Zoom Reflow Discipline", () => {
    it("auth.module.css sectionHeader, sessionItem, and providerItem wrap cleanly on narrow viewports", () => {
      const css = readFileSync(join(UI_DIR, "auth", "auth.module.css"), "utf8");
      // .sectionHeader must allow wrapping to avoid overflowing action buttons on 390px
      expect(css).toMatch(/\.sectionHeader\s*\{[^}]*flex-wrap:\s*wrap/);
      expect(css).toMatch(/\.sessionItem\s*\{[^}]*flex-wrap:\s*wrap/);
      expect(css).toMatch(/\.providerItem\s*\{[^}]*flex-wrap:\s*wrap/);
    });

    it("SavedComparisonActions items wrap gracefully without hard single-row squeezing on 390px", () => {
      const code = readFileSync(join(UI_DIR, "statistics", "SavedComparisonActions.tsx"), "utf8");
      expect(code).toMatch(/flexWrap:\s*["']wrap["']/);
    });

    it("statistics.module.css chartLayout collapses without rigid minmax column overflow", () => {
      const css = readFileSync(join(UI_DIR, "statistics", "statistics.module.css"), "utf8");
      expect(css).toMatch(/@media \(max-width:\s*56rem\)\s*\{[\s\S]*?\.chartLayout\s*\{[^}]*grid-template-columns:\s*1fr/);
    });
  });
});
