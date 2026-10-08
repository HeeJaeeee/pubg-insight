// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { WeaponAnalyticsCollection } from "@/api/product";
import { useComparison } from "@/v2/scenes/detail/ComparePanel";
import type { LoadoutWeapon } from "@/v2/model/player";

const row = (id: string, version = "m1") => ({
  weapon_item_id: id,
  usage_match_count: 3,
  valid_match_count: 5,
  usage_rate: 0.6,
  kills: 4,
  damage: 800,
  average_placement_when_used: 5,
  top10_rate_when_used: 0.5,
  provenance: { parser_version: "p1", metric_definition_version: version },
});

const ids = ["Item_Weapon_A_C", "Item_Weapon_B_C", "Item_Weapon_C_C", "Item_Weapon_D_C", "Item_Weapon_E_C"];
const weapons = { weapons: ids.map((i) => row(i)) } as unknown as WeaponAnalyticsCollection;
const loadout = ids.map((i) => ({ identity: { id: i }, analytics: { weapon_item_id: i } })) as unknown as LoadoutWeapon[];

function setup(w: WeaponAnalyticsCollection = weapons) {
  return renderHook(() =>
    useComparison({
      platform: "steam",
      playerName: "p",
      accountId: "account.1",
      weapons: w,
      attachmentsFor: () => null,
      loadoutWeapons: loadout,
      selectedWeapon: loadout[0] ?? null,
      onSelectWeapon: () => {},
    }),
  );
}

describe("v2 weapon comparison selection", () => {
  it("selects 2..4 weapons, refuses a fifth, and unselects", () => {
    const { result } = setup();
    for (const id of ids.slice(0, 4)) act(() => result.current.state.toggleWeapon(id));
    expect([...result.current.state.weaponIds]).toEqual(ids.slice(0, 4));
    act(() => result.current.state.toggleWeapon(ids[4]!));
    expect(result.current.notice).toBe("max_operands");
    expect(result.current.state.weaponIds.has(ids[4]!)).toBe(false);
    act(() => result.current.state.toggleWeapon(ids[0]!));
    expect(result.current.state.weaponIds.has(ids[0]!)).toBe(false);
  });

  it("blocks operands whose metric definition versions differ", () => {
    const mixed = { weapons: [row(ids[0]!), row(ids[1]!, "m2")] } as unknown as WeaponAnalyticsCollection;
    const { result } = setup(mixed);
    act(() => result.current.state.toggleWeapon(ids[0]!));
    act(() => result.current.state.toggleWeapon(ids[1]!));
    expect(result.current.notice).toBe("metric_version_mismatch");
    expect(result.current.state.weaponIds.size).toBe(1);
  });
});
