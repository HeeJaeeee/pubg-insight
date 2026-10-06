import { describe, expect, it } from "vitest";

import { resolveDamageCauser, resolveMap } from "../../src/v2/assets/registry";
import { combatWeaponColumns } from "../../src/v2/scenes/combat/PlayerCombat";
import { sortRows, type SortColumn } from "../../src/v2/scenes/detail/sortable";

describe("combat support", () => {
  it("maps telemetry damage causers to weapons, including irregular ids", () => {
    expect(resolveDamageCauser("WeapHK416_C").weaponId).toBe("Item_Weapon_HK416_C");
    expect(resolveDamageCauser("WeapWin94_C").weaponId).toBe("Item_Weapon_Win1894_C");
    expect(resolveDamageCauser("WeapJuliesKar98k_C").name).toBe(resolveDamageCauser("WeapKar98k_C").name);
    expect(resolveDamageCauser("ProjGrenade_C").weaponId).toBe("Item_Weapon_Grenade_C");
    expect(resolveDamageCauser("BlueZoneBomb")).toMatchObject({ name: "블루존", weaponId: null });
    expect(resolveDamageCauser("BP_Dirtbike_C").name).toBe("Dirt Bike");
  });

  it("knows telemetry world sizes from the PUBG docs and never guesses unknown maps", () => {
    expect(resolveMap("Baltic_Main").worldSize).toBe(816_000);
    expect(resolveMap("Savage_Main").worldSize).toBe(408_000);
    expect(resolveMap("Chimera_Main").worldSize).toBe(306_000);
    expect(resolveMap("Summerland_Main").worldSize).toBe(204_000);
    expect(resolveMap("Heaven_Main").worldSize).toBe(102_000);
    expect(resolveMap("Future_Main").worldSize).toBeNull();
  });

  it("builds per-weapon combat columns keyed by weapon item id", () => {
    const cols = combatWeaponColumns({
      analyzed_match_count: 3,
      weapons: [{ damage_causer: "WeapHK416_C", kills: 4, knocks: 5, headshot_kills: 1, average_kill_distance_m: 31.5, longest_kill_m: 90 }],
    } as never);
    const hs = cols.find((c) => c.key === "hsRate")!;
    expect(hs.value("Item_Weapon_HK416_C")).toBe(0.25);
    expect(cols.find((c) => c.key === "killDist")!.value("Item_Weapon_HK416_C")).toBe(31.5);
    expect(hs.value("Item_Weapon_AK47_C")).toBeNull();
    expect(combatWeaponColumns({ analyzed_match_count: 0, weapons: [] } as never)).toEqual([]);
  });

  it("sorts rows both ways with nulls always last and stable ties", () => {
    type R = { id: string; v: number | null };
    const rows: R[] = [
      { id: "a", v: 2 },
      { id: "b", v: null },
      { id: "c", v: 5 },
      { id: "d", v: 2 },
    ];
    const cols: SortColumn<R>[] = [{ key: "v", label: "v", value: (r) => r.v }];
    expect(sortRows(rows, cols, { key: "v", dir: "desc" }).map((r) => r.id)).toEqual(["c", "a", "d", "b"]);
    expect(sortRows(rows, cols, { key: "v", dir: "asc" }).map((r) => r.id)).toEqual(["a", "d", "c", "b"]);
    expect(sortRows(rows, cols, null).map((r) => r.id)).toEqual(["a", "b", "c", "d"]);
  });
});
