import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { buildAnalysisSelectionHref } from "@/app/[locale]/players/[platform]/[playerName]/analysis-context";

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

describe("P26 Weapon/Attachment analysis context continuity", () => {
  it("preserves Match origin while changing weapon and clears incompatible attachment context", () => {
    const href = buildAnalysisSelectionHref(
      "/players/steam/WiskyNINJA",
      "weapon=Item_Weapon_HK416_C&attachment=Item_Attach_Old_C&fromMatch=match-secret-p26",
      {
        weaponId: "Item_Weapon_AWM_C",
        attachmentId: null,
      },
    );

    expect(href).toBe(
      "/players/steam/WiskyNINJA?weapon=Item_Weapon_AWM_C&fromMatch=match-secret-p26#weapons",
    );
  });

  it("preserves weapon and Match origin when selecting an attachment", () => {
    const href = buildAnalysisSelectionHref(
      "/players/steam/WiskyNINJA",
      "weapon=Item_Weapon_HK416_C&fromMatch=match-secret-p26",
      {
        attachmentId: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
      },
    );

    expect(href).toBe(
      "/players/steam/WiskyNINJA?weapon=Item_Weapon_HK416_C&fromMatch=match-secret-p26&attachment=Item_Attach_Weapon_Muzzle_Compensator_Large_C#weapons",
    );
  });

  it("requires the Player route to consume attachment context and push selection changes into browser history", () => {
    const playerPage = source("src/app/[locale]/players/[platform]/[playerName]/page.tsx");

    expect(playerPage).toContain("useRouter");
    expect(playerPage).toContain('searchParams.get("attachment")');
    expect(playerPage).toContain("buildAnalysisSelectionHref");
    expect(playerPage).toContain("router.push(");
  });
});
