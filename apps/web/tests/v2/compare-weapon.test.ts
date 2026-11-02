import { describe, expect, it } from "vitest";

import { bestIndexes, buildWeaponRows, weaponChoices, type ComparePlayerData } from "@/v2/model/compare";

const w = (id: string, usage: number, kills: number, damage: number) => ({
  weapon_item_id: id,
  usage_match_count: usage,
  kills,
  damage,
  valid_match_count: usage,
  usage_rate: 0.5,
  provenance: { sample_size: 16 },
});
const player = (name: string, weapons: ReturnType<typeof w>[] | null): ComparePlayerData =>
  ({ key: name, platform: "steam", playerName: name, season: null, ranked: null, matches: null, mastery: null, weapons: weapons ? { weapons } : null }) as unknown as ComparePlayerData;

describe("compare by weapon", () => {
  const a = player("a", [w("Item_Weapon_BerylM762_C", 8, 12, 2400)]);
  const b = player("b", [w("Item_Weapon_BerylM762_C", 4, 2, 400), w("Item_Weapon_AK47_C", 1, 0, 10)]);
  const c = player("c", [w("Item_Weapon_AK47_C", 5, 3, 300)]);
  const d = player("d", null);

  it("lists each player's main weapon once", () => {
    const keys = weaponChoices([a, b, c, d]).map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toHaveLength(2);
  });

  it("never-used is null and never best", () => {
    const key = weaponChoices([a, b, c, d])[0]!.key;
    const rows = buildWeaponRows([a, b, c, d], key);
    const kills = rows.find((r) => r.key === "w-kills")!;
    expect(kills.values).toEqual([1.5, 0.5, null, null]);
    expect(bestIndexes(kills)).toEqual([0]);
  });
});
