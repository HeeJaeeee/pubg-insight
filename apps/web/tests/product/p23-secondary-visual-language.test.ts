import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

describe("P23 Account/Auth visual language", () => {
  it("keeps the Auth container structural instead of rendering a raised dashboard card", () => {
    const css = source("src/ui/auth/auth.module.css");

    expect(css).toMatch(/\.authContainer\s*\{[^}]*background:\s*transparent/s);
    expect(css).not.toMatch(/\.authContainer\s*\{[^}]*box-shadow:/s);
    expect(css).not.toMatch(/\.authContainer\s*\{[^}]*border:\s*1px/s);
  });

  it("uses divider-led account rows instead of repeated boxed player cards", () => {
    const css = source("src/ui/account/account.module.css");

    for (const selector of ["defaultPlayerCard", "itemCard"]) {
      expect(css).toMatch(
        new RegExp(
          String.raw`\.${selector}\s*\{[^}]*background:\s*transparent[^}]*border-block`,
          "s",
        ),
      );
      expect(css).not.toMatch(
        new RegExp(String.raw`\.${selector}\s*\{[^}]*border:\s*1px`, "s"),
      );
    }
  });

  it("uses divider-led session/provider rows instead of nested settings cards", () => {
    const css = source("src/ui/auth/auth.module.css");

    for (const selector of ["sessionItem", "providerItem"]) {
      expect(css).toMatch(
        new RegExp(
          String.raw`\.${selector}\s*\{[^}]*background:\s*transparent[^}]*border-block`,
          "s",
        ),
      );
      expect(css).not.toMatch(
        new RegExp(String.raw`\.${selector}\s*\{[^}]*border:\s*1px`, "s"),
      );
    }
  });
});
