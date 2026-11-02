import { describe, expect, it } from "vitest";

import type { PatchNote } from "@/api/patchNotes";
import { patchItemMatchesWeapon, weaponIdsForPatchItem } from "@/v2/assets/registry";
import { latestPatchFor } from "@/v2/scenes/patchnotes/PatchNotesScene";

const change = (items: string[], direction: PatchNote["changes"][number]["direction"]) => ({
  group: "LMG 밸런스 조정",
  items,
  stat: "차량 대상 피해량",
  before: "1.1배",
  after: "1.0배",
  direction,
  source_line: "M249, RPD : 1.1배 → 1.0배",
});

const note = (version: string, published_on: string, changes: PatchNote["changes"]): PatchNote => ({
  news_id: version.replace(".", ""),
  version,
  title: `패치 노트 - 업데이트 ${version}`,
  source_url: "https://pubg.com/ko/news/1",
  published_on,
  status: "published",
  sections: ["LMG 밸런스 조정"],
  changes,
  unparsed: [],
});

const NOW = new Date("2026-10-31T00:00:00Z").getTime();

describe("patch-note weapon mapping", () => {
  it("maps official names and classes to registry weapons", () => {
    expect(weaponIdsForPatchItem("M249")).toEqual(["Item_Weapon_M249_C"]);
    expect(weaponIdsForPatchItem("DP-28")).toEqual(["Item_Weapon_DP28_C"]);
    expect(weaponIdsForPatchItem("LMG").sort()).toEqual(
      ["Item_Weapon_DP28_C", "Item_Weapon_M249_C", "Item_Weapon_MG3_C", "Item_Weapon_RPD_C"].sort(),
    );
    expect(weaponIdsForPatchItem("LMG 밸런스 조정")).toEqual([]);
    expect(weaponIdsForPatchItem("")).toEqual([]);
    // M416 telemetry ids are aliases of the HK416 render
    expect(patchItemMatchesWeapon("M416", "Item_Weapon_HK416_C")).toBe(true);
    expect(patchItemMatchesWeapon("M416", "Item_Weapon_M416_C")).toBe(true);
    expect(patchItemMatchesWeapon("M249", "Item_Weapon_HK416_C")).toBe(false);
  });

  it("badges the newest recent patch that changed the weapon", () => {
    const notes = [
      note("43.2", "2026-10-13T00:00:00Z", []),
      note("43.1", "2026-09-09T00:00:00Z", [change(["M249", "RPD"], "nerf"), change(["RPD"], "adjusted")]),
    ];
    expect(latestPatchFor("Item_Weapon_M249_C", notes, NOW)).toMatchObject({ direction: "nerf", note: { version: "43.1" } });
    // a neutral change (spawn rate) does not dilute the nerf
    expect(latestPatchFor("Item_Weapon_RPD_C", notes, NOW)?.direction).toBe("nerf");
    // buff and nerf in one update read as "adjusted"
    const mixed = [note("43.1", "2026-09-09T00:00:00Z", [change(["M249"], "nerf"), change(["LMG"], "buff")])];
    expect(latestPatchFor("Item_Weapon_M249_C", mixed, NOW)?.direction).toBe("adjusted");
    const onlyNeutral = [note("43.1", "2026-09-09T00:00:00Z", [change(["M249"], "adjusted")])];
    expect(latestPatchFor("Item_Weapon_M249_C", onlyNeutral, NOW)?.direction).toBe("adjusted");
    expect(latestPatchFor("Item_Weapon_HK416_C", notes, NOW)).toBeNull();
    // older than 60 days: history, no badge
    expect(latestPatchFor("Item_Weapon_M249_C", notes, new Date("2026-12-31T00:00:00Z").getTime())).toBeNull();
    expect(latestPatchFor("Item_Weapon_M249_C", undefined, NOW)).toBeNull();
    // only the newest patch that changed weapons counts: it left M249 alone, so the older nerf gives no badge
    const later = [note("43.2", "2026-10-20T00:00:00Z", [change(["RPD"], "buff")]), note("43.1", "2026-09-09T00:00:00Z", [change(["M249"], "nerf")])];
    expect(latestPatchFor("Item_Weapon_M249_C", later, NOW)).toBeNull();
    expect(latestPatchFor("Item_Weapon_RPD_C", later, NOW)).toMatchObject({ direction: "buff", note: { version: "43.2" } });
  });
});
