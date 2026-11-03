import { describe, expect, it } from "vitest";

import { rankByClass } from "@/v2/model/weaponRanking";

const row = (id: string, uses: number, kills = 0, place: number | null = 5) => ({
  weapon_item_id: id, uses, attacks: uses * 10, kills, damage: uses * 100, average_placement: place, top10_rate: place == null ? null : 0.5,
});

describe("rankByClass", () => {
  it("groups by class, drops unknown ids and other classes, shares sum to 1 within a class", () => {
    const r = rankByClass([row("Item_Weapon_HK416_C", 60, 30), row("Item_Weapon_AK47_C", 40), row("Item_Weapon_Kar98k_C", 10), row("Item_Weapon_Nope_C", 99), row("Item_Weapon_Grenade_C", 99)]);
    expect(r.AR.map((w) => w.identity.id)).toEqual(["Item_Weapon_HK416_C", "Item_Weapon_AK47_C"]);
    expect(r.AR.reduce((s, w) => s + w.share, 0)).toBeCloseTo(1);
    expect(r.AR[0]!.share).toBeCloseTo(0.6);
    expect(r.AR[0]!.killsPerUse).toBeCloseTo(0.5);
    expect(r.SR).toHaveLength(1);
    expect(r.SR[0]!.share).toBe(1);
    expect(r.SMG).toEqual([]);
  });
});
