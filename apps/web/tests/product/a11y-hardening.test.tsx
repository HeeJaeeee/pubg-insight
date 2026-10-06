/**
 * @vitest-environment jsdom
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const SRC_DIR = join(WEB_ROOT, "src");
const APP_DIR = join(SRC_DIR, "app", "[locale]");
const UI_DIR = join(SRC_DIR, "ui");

function walkFiles(dir: string, ext = [".ts", ".tsx", ".css"]): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry !== "node_modules" && entry !== ".next") {
        files.push(...walkFiles(full, ext));
      }
    } else if (ext.some((e) => entry.endsWith(e))) {
      files.push(full);
    }
  }
  return files;
}

describe("Phase 8 Keyboard & Semantic Accessibility Hardening Contract (P8-04-01 RED)", () => {
  describe("Skip Link & Main Content Landmark (WCAG 2.4.1)", () => {
    it("layout.tsx renders an accessible skip link targeting #main-content", () => {
      const layoutCode = readFileSync(join(APP_DIR, "layout.tsx"), "utf8");
      expect(layoutCode).toMatch(/href="#main-content"/);
      expect(layoutCode).toMatch(/본문으로 건너뛰기/);
    });

    it("global.css styles the skip link with high-contrast visible focus", () => {
      const css = readFileSync(join(UI_DIR, "global.css"), "utf8");
      expect(css).toMatch(/\.skipLink/);
      expect(css).toMatch(/\.skipLink:focus-visible/);
    });

    it("every route root owns or delegates to a single <main id=\"main-content\"> landmark", () => {
      const directMainRoutes = [
        join(APP_DIR, "page.tsx"),
        join(APP_DIR, "players", "[platform]", "[playerName]", "page.tsx"),
        join(APP_DIR, "players", "[platform]", "[playerName]", "statistics", "page.tsx"),
      ];
      const secondaryRoutes = [
        join(APP_DIR, "account", "page.tsx"),
        join(APP_DIR, "(auth)", "login", "page.tsx"),
        join(APP_DIR, "(auth)", "signup", "page.tsx"),
        join(APP_DIR, "(auth)", "reset-password", "page.tsx"),
      ];

      for (const route of directMainRoutes) {
        const content = readFileSync(route, "utf8");
        expect(content, `Missing <main id="main-content"> in ${route.replace(WEB_ROOT, "")}`).toMatch(
          /<main[^>]*id="main-content"/
        );
      }

      for (const route of secondaryRoutes) {
        const content = readFileSync(route, "utf8");
        expect(content, `Missing SecondaryShell delegation in ${route.replace(WEB_ROOT, "")}`).toContain(
          "<SecondaryShell"
        );
        expect(content).not.toMatch(/<main[^>]*id="main-content"/);
      }

      const secondaryShell = readFileSync(
        join(UI_DIR, "navigation", "SecondaryShell.tsx"),
        "utf8",
      );
      expect(secondaryShell).toMatch(/<main[^>]*id="main-content"/);
    });
  });

  describe("Focus Visibility Contract & Token Integrity", () => {
    it("account.module.css .itemLink uses valid box-shadow for focus ring", () => {
      const css = readFileSync(join(UI_DIR, "account", "account.module.css"), "utf8");
      // Must not use invalid 'outline: 2px solid var(--focus-ring)'
      expect(css).not.toMatch(/outline:\s*2px solid var\(--focus-ring\)/);
      expect(css).toMatch(/\.itemLink:focus-visible\s*\{[^}]*box-shadow:\s*var\(--focus-ring\)/);
    });

    it("zero occurrences of undefined --color-status-danger across all source files", () => {
      const allFiles = walkFiles(SRC_DIR, [".ts", ".tsx", ".css"]);
      const offenders: string[] = [];
      for (const file of allFiles) {
        const content = readFileSync(file, "utf8");
        if (content.includes("--color-status-danger")) {
          offenders.push(file.replace(WEB_ROOT, ""));
        }
      }
      expect(offenders, `Files containing undefined token --color-status-danger: ${offenders.join(", ")}`).toEqual([]);
    });
  });

  describe("Truthful Semantic Roles (Invariant 93)", () => {
    it("apps/web/src/app/[locale]/page.tsx has zero fake role='radiogroup' or role='radio' on static text", () => {
      const code = readFileSync(join(APP_DIR, "page.tsx"), "utf8");
      expect(code).not.toMatch(/role="radiogroup"/);
      expect(code).not.toMatch(/role="radio"/);
    });

    it("PlayerVerticalSlice.tsx weapon buttons provide aria-pressed and role='toolbar'", () => {
      const code = readFileSync(join(UI_DIR, "product", "PlayerVerticalSlice.tsx"), "utf8");
      expect(code).toMatch(/role="toolbar"/);
      expect(code).toMatch(/aria-pressed=\{isSelected\}/);
    });
  });
});
