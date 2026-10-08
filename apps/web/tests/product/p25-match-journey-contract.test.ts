import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

describe("P25 Match Detail journey contract", () => {

  it("makes Recent Match entries navigable rather than local selection-only buttons", () => {
    const rail = source("src/ui/product/RecentMatchRail.tsx");

    expect(rail).toContain('from "next/link"');
    expect(rail).toContain("href");
    expect(rail).not.toContain("onSelectMatch");
    expect(rail).not.toContain("selectedMatchId");
    expect(rail).not.toContain("<button");
  });


  it("keeps raw match IDs out of normal Recent Match copy", () => {
    const rail = source("src/ui/product/RecentMatchRail.tsx");

    expect(rail).not.toMatch(/>\s*\{match\.match_id\}\s*</);
    expect(rail).toContain("matchTime");
    expect(rail).toContain("placement");
  });
});
