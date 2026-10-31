import { describe, expect, it } from "vitest";

import type { PatchChange } from "@/api/patchNotes";
import { directionArrows, groupByWeapon } from "@/v2/scenes/patchnotes/PatchNotesScene";

const c = (items: string[], direction: PatchChange["direction"], stat = "차량 대상 피해량"): PatchChange => ({
  group: "LMG 밸런스 조정",
  items,
  stat,
  before: null,
  after: "x",
  direction,
  source_line: "",
});

describe("patch notes per weapon", () => {
  const changes = [
    c(["LMG"], "nerf", "조준 속도"),
    c(["M249", "RPD"], "nerf"),
    c(["RPD"], "buff", "반동"),
    c(["M249"], "adjusted", "월드 스폰량"),
    c(["Red Dot"], "buff", "파츠"),
  ];
  const { weapons, rest } = groupByWeapon(changes);
  const rows = (id: string) => weapons.find((w) => w.id === id)!.rows;

  it("puts every change on each weapon it names, class tokens on the whole class (marked shared)", () => {
    expect(weapons.map((w) => w.id).sort()).toEqual(["Item_Weapon_DP28_C", "Item_Weapon_M249_C", "Item_Weapon_MG3_C", "Item_Weapon_RPD_C"]);
    expect(rows("Item_Weapon_M249_C").map((r) => [r.change.stat, r.shared])).toEqual([["조준 속도", true], ["차량 대상 피해량", false], ["월드 스폰량", false]]);
    expect(rows("Item_Weapon_DP28_C")).toHaveLength(1);
  });

  it("keeps changes that name no weapon as the remainder", () => {
    expect(rest.map((r) => r.items[0])).toEqual(["Red Dot"]);
  });

  it("shows one arrow per buff and nerf (max 3 each), buffs first; neutral only when alone", () => {
    expect(directionArrows(rows("Item_Weapon_RPD_C")).map((a) => a.mark).join("")).toBe("▲▼▼");
    expect(directionArrows(rows("Item_Weapon_M249_C")).map((a) => a.mark).join("")).toBe("▼▼");
    const many = Array.from({ length: 5 }, () => ({ change: c(["M249"], "nerf") }));
    expect(directionArrows(many)).toHaveLength(3);
    expect(directionArrows([{ change: c(["M249"], "adjusted") }]).map((a) => a.mark).join("")).toBe("◆");
    expect(directionArrows([])).toEqual([]);
  });
});
