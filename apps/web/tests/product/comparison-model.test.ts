import { describe, expect, it } from "vitest";
import type {
  AttachmentDenseRow,
  ComparisonSelection,
  WeaponDenseRow,
} from "@/api/statistics";
import {
  toggleAttachmentComparison,
  toggleWeaponComparison,
} from "@/api/statistics";

const weaponRows: WeaponDenseRow[] = ["A", "B", "C", "D", "E"].map((id, index) => ({
  weaponItemId: id,
  usageMatchCount: 5 - index,
  validMatchCount: 5,
  usageRate: index === 4 ? null : (5 - index) / 5,
  kills: 5 - index,
  damage: 100 * (5 - index),
  averagePlacementWhenUsed: index === 4 ? null : index + 1,
  top10RateWhenUsed: index === 4 ? null : 0.5,
  parserVersion: "1.0.0",
  metricDefinitionVersion: "1.0.0",
}));

const attachmentRows: AttachmentDenseRow[] = ["grip", "mag", "scope"].map((id) => ({
  weaponItemId: "A",
  attachmentItemId: id,
  attachmentUsageMatchCount: 2,
  weaponUsageMatchCount: 4,
  attachmentUsageRate: 0.5,
  averagePlacementWhenUsed: 3,
  top10RateWhenUsed: 0.5,
  parserVersion: "1.0.0",
  metricDefinitionVersion: "1.0.0",
}));

function addWeapon(
  selection: ComparisonSelection,
  itemId: string,
  rows = weaponRows
): ComparisonSelection {
  const result = toggleWeaponComparison(
    selection,
    { platform: "steam", playerName: "DensePlayer" },
    itemId,
    rows
  );
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.reason);
  return result.selection;
}

describe("Phase 7 bounded comparison model", () => {
  it("accepts 2..4 same-player weapon operands and rejects a fifth without dropping selection", () => {
    let selection: ComparisonSelection = null;
    selection = addWeapon(selection, "A");
    selection = addWeapon(selection, "B");
    selection = addWeapon(selection, "C");
    selection = addWeapon(selection, "D");

    expect(selection).toEqual({
      kind: "weapon",
      platform: "steam",
      playerName: "DensePlayer",
      itemIds: ["A", "B", "C", "D"],
    });

    const fifth = toggleWeaponComparison(
      selection,
      { platform: "steam", playerName: "DensePlayer" },
      "E",
      weaponRows
    );
    expect(fifth).toEqual({ ok: false, reason: "max_operands" });
    if (!selection) throw new Error("weapon selection unexpectedly cleared");
    expect(selection.itemIds).toEqual(["A", "B", "C", "D"]);
  });

  it("locks attachment comparison to one parent weapon and rejects family mixing", () => {
    const first = toggleAttachmentComparison(
      null,
      {
        platform: "steam",
        playerName: "DensePlayer",
        parentWeaponItemId: "A",
      },
      "grip",
      attachmentRows
    );
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error(first.reason);

    const wrongParent = toggleAttachmentComparison(
      first.selection,
      {
        platform: "steam",
        playerName: "DensePlayer",
        parentWeaponItemId: "B",
      },
      "scope",
      attachmentRows
    );
    expect(wrongParent).toEqual({ ok: false, reason: "incompatible" });

    const mixedFamily = toggleWeaponComparison(
      first.selection,
      { platform: "steam", playerName: "DensePlayer" },
      "A",
      weaponRows
    );
    expect(mixedFamily).toEqual({ ok: false, reason: "incompatible" });
  });

  it("rejects cross-player context and metric-definition version mismatch", () => {
    const first = addWeapon(null, "A");

    const otherPlayer = toggleWeaponComparison(
      first,
      { platform: "steam", playerName: "OtherPlayer" },
      "B",
      weaponRows
    );
    expect(otherPlayer).toEqual({ ok: false, reason: "incompatible" });

    const mismatchedRows: WeaponDenseRow[] = weaponRows.map((row) =>
      row.weaponItemId === "B"
        ? { ...row, metricDefinitionVersion: "2.0.0" }
        : row
    );
    const versionMismatch = toggleWeaponComparison(
      first,
      { platform: "steam", playerName: "DensePlayer" },
      "B",
      mismatchedRows
    );
    expect(versionMismatch).toEqual({ ok: false, reason: "metric_version_mismatch" });
  });

  it("deselects deterministically and never produces winner/score/rank output", () => {
    let selection = addWeapon(null, "A");
    selection = addWeapon(selection, "B");

    const removeA = toggleWeaponComparison(
      selection,
      { platform: "steam", playerName: "DensePlayer" },
      "A",
      weaponRows
    );
    expect(removeA).toEqual({
      ok: true,
      selection: {
        kind: "weapon",
        platform: "steam",
        playerName: "DensePlayer",
        itemIds: ["B"],
      },
    });
    expect(removeA).not.toHaveProperty("winner");
    expect(removeA).not.toHaveProperty("score");
    expect(removeA).not.toHaveProperty("rank");
  });
});
