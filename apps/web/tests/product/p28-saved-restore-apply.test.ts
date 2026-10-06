import { describe, expect, it } from "vitest";
import type { SavedComparisonRecipe } from "@/api/statistics";
import {
  applySavedComparisonToSelection,
  resolveSavedComparisonOperands,
} from "@/api/statistics";

const context = {
  platform: "steam",
  playerName: "DensePlayer",
  accountId: "account.phase7",
};

const weaponRecipe: SavedComparisonRecipe = {
  comparison_kind: "weapon",
  platform: "steam",
  player_name: "DensePlayer",
  account_id: "account.phase7",
  parent_weapon_item_id: null,
  item_ids: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
};

const attachmentRecipe: SavedComparisonRecipe = {
  comparison_kind: "attachment",
  platform: "steam",
  player_name: "DensePlayer",
  account_id: "account.phase7",
  parent_weapon_item_id: "Item_Weapon_HK416_C",
  item_ids: ["Grip_A", "Mag_B"],
};

describe("P28 saved-comparison restore (R03 -> ACC-18)", () => {
  it("restores a weapon recipe into a live selection", () => {
    expect(applySavedComparisonToSelection(weaponRecipe, context)).toEqual({
      ok: true,
      selection: {
        kind: "weapon",
        platform: "steam",
        playerName: "DensePlayer",
        itemIds: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
      },
    });
  });

  it("restores an attachment recipe with its parent weapon", () => {
    expect(applySavedComparisonToSelection(attachmentRecipe, context)).toEqual({
      ok: true,
      selection: {
        kind: "attachment",
        platform: "steam",
        playerName: "DensePlayer",
        parentWeaponItemId: "Item_Weapon_HK416_C",
        itemIds: ["Grip_A", "Mag_B"],
      },
    });
  });

  it("rejects foreign player, platform, and owner recipes without fabricating", () => {
    expect(
      applySavedComparisonToSelection(
        { ...weaponRecipe, player_name: "OtherPlayer" },
        context
      )
    ).toEqual({ ok: false, reason: "incompatible" });
    expect(
      applySavedComparisonToSelection(
        { ...weaponRecipe, platform: "xbox" },
        context
      )
    ).toEqual({ ok: false, reason: "incompatible" });
    expect(
      applySavedComparisonToSelection(
        { ...weaponRecipe, account_id: "account.foreign" },
        context
      )
    ).toEqual({ ok: false, reason: "incompatible" });
  });

  it("rejects malformed recipes: wrong size, missing parent, bad kind", () => {
    expect(
      applySavedComparisonToSelection(
        { ...weaponRecipe, item_ids: ["Only_One"] },
        context
      )
    ).toEqual({ ok: false, reason: "incompatible" });
    expect(
      applySavedComparisonToSelection(
        { ...weaponRecipe, item_ids: ["A", "B", "C", "D", "E"] },
        context
      )
    ).toEqual({ ok: false, reason: "incompatible" });
    expect(
      applySavedComparisonToSelection(
        { ...attachmentRecipe, parent_weapon_item_id: null },
        context
      )
    ).toEqual({ ok: false, reason: "incompatible" });
    expect(
      applySavedComparisonToSelection(
        {
          ...weaponRecipe,
          comparison_kind: "unknown" as unknown as "weapon",
        },
        context
      )
    ).toEqual({ ok: false, reason: "incompatible" });
  });

  it("partitions operands into available and missing without replacements", () => {
    expect(
      resolveSavedComparisonOperands(
        ["Grip_A", "Gone_X", "Mag_B", "Grip_A"],
        ["Grip_A", "Mag_B", "Scope_C"]
      )
    ).toEqual({ available: ["Grip_A", "Mag_B"], missing: ["Gone_X"] });
    expect(resolveSavedComparisonOperands([], ["Grip_A"])).toEqual({
      available: [],
      missing: [],
    });
  });
});
