import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const statsPage = readFileSync(
  join(WEB_ROOT, "src", "app", "[locale]", "players", "[platform]", "[playerName]", "statistics", "page.tsx"),
  "utf8"
);

describe("P16 progressive dense-statistics loading", () => {
  it("keeps the shared player navigation visible while dense queries are loading", () => {
    expect(statsPage).toContain("<AppShell");
    expect(statsPage).toContain('activeSection="statistics"');
    expect(statsPage).toContain("DenseStatisticsLoading");
    expect(statsPage).not.toContain(
      "if (playerQuery.isLoading || matchesQuery.isLoading || weaponsQuery.isLoading)"
    );
  });

  it("does not serialize the dense shell behind attachment data", () => {
    expect(statsPage).toContain("enabled: Boolean(activeWeaponId)");
    expect(statsPage).not.toContain("attachmentsQuery.isLoading ||");
  });
});
