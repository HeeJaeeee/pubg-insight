import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

describe("P25 Match Detail journey contract", () => {
  it("has a Player-scoped refresh-safe Match Detail page that consumes the existing typed Match query", () => {
    const relative =
      "src/app/[locale]/players/[platform]/[playerName]/matches/[matchId]/page.tsx";
    const absolute = join(WEB_ROOT, relative);

    expect(existsSync(absolute)).toBe(true);

    if (!existsSync(absolute)) return;
    const contents = readFileSync(absolute, "utf8");

    expect(contents).toContain("matchDetailQueryOptions");
    expect(contents).toContain("playerName");
    expect(contents).toContain("matchId");
    expect(contents).not.toMatch(/>\s*\{?matchId\}?\s*</);
  });

  it("makes Recent Match entries navigable rather than local selection-only buttons", () => {
    const rail = source("src/ui/product/RecentMatchRail.tsx");

    expect(rail).toContain('from "next/link"');
    expect(rail).toContain("href");
    expect(rail).not.toContain("onSelectMatch");
    expect(rail).not.toContain("selectedMatchId");
    expect(rail).not.toContain("<button");
  });

  it("removes selectedMatchId-only state from Player and supplies the Player-scoped Match route", () => {
    const player = source("src/app/[locale]/players/[platform]/[playerName]/page.tsx");

    expect(player).not.toContain("selectedMatchId");
    expect(player).not.toContain("setSelectedMatchId");
    expect(player).toContain("/matches/");
  });

  it("keeps raw match IDs out of normal Recent Match copy", () => {
    const rail = source("src/ui/product/RecentMatchRail.tsx");

    expect(rail).not.toMatch(/>\s*\{match\.match_id\}\s*</);
    expect(rail).toContain("matchTime");
    expect(rail).toContain("placement");
  });
});
