import type {
  AttachmentAnalyticsCollection,
  RecentMatch,
  WeaponAnalyticsCollection,
} from "@/api/product";

export type ComparisonKind = "weapon" | "attachment";

export type WeaponComparisonSelection = {
  kind: "weapon";
  platform: string;
  playerName: string;
  itemIds: readonly string[];
};

export type AttachmentComparisonSelection = {
  kind: "attachment";
  platform: string;
  playerName: string;
  parentWeaponItemId: string;
  itemIds: readonly string[];
};

export type ComparisonSelection =
  | WeaponComparisonSelection
  | AttachmentComparisonSelection
  | null;

export type ComparisonToggleResult =
  | { ok: true; selection: ComparisonSelection }
  | {
      ok: false;
      reason: "incompatible" | "max_operands" | "metric_version_mismatch";
    };

export interface WeaponComparisonContext {
  platform: string;
  playerName: string;
}

export interface AttachmentComparisonContext extends WeaponComparisonContext {
  parentWeaponItemId: string;
}

export interface PlacementPoint {
  matchId: string;
  endedAt: string | null;
  placement: number | null;
  sourceIndex: number;
}

export interface PlacementDistributionBin {
  placement: number;
  count: number;
}

export interface WeaponDenseRow {
  weaponItemId: string;
  usageMatchCount: number;
  validMatchCount: number;
  usageRate: number | null;
  kills: number;
  damage: number;
  averagePlacementWhenUsed: number | null;
  top10RateWhenUsed: number | null;
  parserVersion: string;
  metricDefinitionVersion: string;
}

export interface AttachmentDenseRow {
  weaponItemId: string;
  attachmentItemId: string;
  attachmentUsageMatchCount: number;
  weaponUsageMatchCount: number;
  attachmentUsageRate: number | null;
  averagePlacementWhenUsed: number | null;
  top10RateWhenUsed: number | null;
  parserVersion: string;
  metricDefinitionVersion: string;
}

export function buildPlacementPoints(
  matches: readonly RecentMatch[]
): PlacementPoint[] {
  return matches
    .map((match, sourceIndex) => ({
      matchId: match.match_id,
      endedAt: match.ended_at ?? null,
      placement: match.placement ?? null,
      sourceIndex,
    }))
    .sort((left, right) => {
      if (left.endedAt === right.endedAt) {
        return left.sourceIndex - right.sourceIndex;
      }
      if (left.endedAt === null) {
        return 1;
      }
      if (right.endedAt === null) {
        return -1;
      }
      return left.endedAt < right.endedAt ? -1 : 1;
    });
}

export function buildPlacementDistribution(
  matches: readonly RecentMatch[]
): PlacementDistributionBin[] {
  const counts = new Map<number, number>();

  for (const match of matches) {
    if (match.placement == null) {
      continue;
    }
    counts.set(match.placement, (counts.get(match.placement) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([placement, count]) => ({ placement, count }))
    .sort((left, right) => left.placement - right.placement);
}

export function buildWeaponDenseRows(
  collection: WeaponAnalyticsCollection
): WeaponDenseRow[] {
  return (collection.weapons ?? [])
    .map((weapon) => ({
      weaponItemId: weapon.weapon_item_id,
      usageMatchCount: weapon.usage_match_count,
      validMatchCount: weapon.valid_match_count,
      usageRate: weapon.usage_rate,
      kills: weapon.kills,
      damage: weapon.damage,
      averagePlacementWhenUsed: weapon.average_placement_when_used,
      top10RateWhenUsed: weapon.top10_rate_when_used,
      parserVersion: weapon.provenance.parser_version,
      metricDefinitionVersion: weapon.provenance.metric_definition_version,
    }))
    .sort((left, right) => {
      if (left.usageMatchCount !== right.usageMatchCount) {
        return right.usageMatchCount - left.usageMatchCount;
      }
      return left.weaponItemId < right.weaponItemId
        ? -1
        : left.weaponItemId > right.weaponItemId
          ? 1
          : 0;
    });
}

export function buildAttachmentDenseRows(
  collection: AttachmentAnalyticsCollection
): AttachmentDenseRow[] {
  return (collection.attachments ?? [])
    .map((attachment) => ({
      weaponItemId: attachment.weapon_item_id,
      attachmentItemId: attachment.attachment_item_id,
      attachmentUsageMatchCount: attachment.attachment_usage_match_count,
      weaponUsageMatchCount: attachment.weapon_usage_match_count,
      attachmentUsageRate: attachment.attachment_usage_rate,
      averagePlacementWhenUsed: attachment.average_placement_when_used,
      top10RateWhenUsed: attachment.top10_rate_when_used,
      parserVersion: attachment.provenance.parser_version,
      metricDefinitionVersion: attachment.provenance.metric_definition_version,
    }))
    .sort((left, right) =>
      left.attachmentItemId < right.attachmentItemId
        ? -1
        : left.attachmentItemId > right.attachmentItemId
          ? 1
          : 0
    );
}

function versionsMatch(versions: readonly string[]): boolean {
  return new Set(versions).size <= 1;
}

export function toggleWeaponComparison(
  selection: ComparisonSelection,
  context: WeaponComparisonContext,
  itemId: string,
  rows: readonly WeaponDenseRow[]
): ComparisonToggleResult {
  const candidate = rows.find((row) => row.weaponItemId === itemId);
  if (!candidate) {
    return { ok: false, reason: "incompatible" };
  }

  if (selection !== null && selection.kind !== "weapon") {
    return { ok: false, reason: "incompatible" };
  }
  if (
    selection !== null &&
    (selection.platform !== context.platform || selection.playerName !== context.playerName)
  ) {
    return { ok: false, reason: "incompatible" };
  }

  if (selection?.itemIds.includes(itemId)) {
    const itemIds = selection.itemIds.filter((existing) => existing !== itemId);
    return {
      ok: true,
      selection:
        itemIds.length === 0
          ? null
          : { ...selection, itemIds },
    };
  }

  if (selection !== null && selection.itemIds.length >= 4) {
    return { ok: false, reason: "max_operands" };
  }

  const currentRows =
    selection?.itemIds.map((selectedId) =>
      rows.find((row) => row.weaponItemId === selectedId)
    ) ?? [];
  if (currentRows.some((row) => row === undefined)) {
    return { ok: false, reason: "incompatible" };
  }
  if (
    !versionsMatch([
      ...currentRows.map((row) => row!.metricDefinitionVersion),
      candidate.metricDefinitionVersion,
    ])
  ) {
    return { ok: false, reason: "metric_version_mismatch" };
  }

  return {
    ok: true,
    selection: {
      kind: "weapon",
      platform: context.platform,
      playerName: context.playerName,
      itemIds: [...(selection?.itemIds ?? []), itemId],
    },
  };
}

export interface SavedComparisonRecipe {
  comparison_kind: "weapon" | "attachment";
  platform: string;
  player_name?: string | null;
  account_id: string;
  parent_weapon_item_id?: string | null;
  item_ids: readonly string[];
}

export type RestoreResult =
  | { ok: true; selection: Exclude<ComparisonSelection, null> }
  | { ok: false; reason: "incompatible" };

export interface OperandResolution {
  available: string[];
  missing: string[];
}

/**
 * Rebuild a live comparison selection from a saved recipe without contacting
 * the server. Rejects foreign-player, foreign-platform, foreign-owner,
 * malformed-kind, missing-parent, and out-of-range (not 2..4) recipes instead
 * of fabricating a partial selection.
 */
export function applySavedComparisonToSelection(
  recipe: SavedComparisonRecipe,
  context: { platform: string; playerName: string; accountId: string }
): RestoreResult {
  if (
    !recipe ||
    (recipe.comparison_kind !== "weapon" &&
      recipe.comparison_kind !== "attachment")
  ) {
    return { ok: false, reason: "incompatible" };
  }
  if (recipe.platform !== context.platform) {
    return { ok: false, reason: "incompatible" };
  }
  const recipePlayer = (recipe.player_name ?? "").trim();
  if (recipePlayer.length > 0 && recipePlayer !== context.playerName) {
    return { ok: false, reason: "incompatible" };
  }
  if (!context.accountId || recipe.account_id !== context.accountId) {
    return { ok: false, reason: "incompatible" };
  }
  const itemIds = [...new Set(recipe.item_ids ?? [])];
  if (itemIds.length < 2 || itemIds.length > 4) {
    return { ok: false, reason: "incompatible" };
  }
  if (recipe.comparison_kind === "attachment") {
    const parentWeaponItemId = (recipe.parent_weapon_item_id ?? "").trim();
    if (parentWeaponItemId.length === 0) {
      return { ok: false, reason: "incompatible" };
    }
    return {
      ok: true,
      selection: {
        kind: "attachment",
        platform: context.platform,
        playerName: context.playerName,
        parentWeaponItemId,
        itemIds,
      },
    };
  }
  return {
    ok: true,
    selection: {
      kind: "weapon",
      platform: context.platform,
      playerName: context.playerName,
      itemIds,
    },
  };
}

/**
 * Partition recipe operands into currently-available and missing ids against
 * the live dense rows. Missing ids are reported, never replaced.
 */
export function resolveSavedComparisonOperands(
  itemIds: readonly string[],
  availableIds: readonly string[]
): OperandResolution {
  const availableSet = new Set(availableIds);
  const available: string[] = [];
  const missing: string[] = [];
  for (const itemId of new Set(itemIds)) {
    if (availableSet.has(itemId)) {
      available.push(itemId);
    } else {
      missing.push(itemId);
    }
  }
  return { available, missing };
}

export function toggleAttachmentComparison(
  selection: ComparisonSelection,
  context: AttachmentComparisonContext,
  itemId: string,
  rows: readonly AttachmentDenseRow[]
): ComparisonToggleResult {
  const candidate = rows.find(
    (row) =>
      row.attachmentItemId === itemId &&
      row.weaponItemId === context.parentWeaponItemId
  );
  if (!candidate) {
    return { ok: false, reason: "incompatible" };
  }

  if (selection !== null && selection.kind !== "attachment") {
    return { ok: false, reason: "incompatible" };
  }
  if (
    selection !== null &&
    (selection.platform !== context.platform ||
      selection.playerName !== context.playerName ||
      selection.parentWeaponItemId !== context.parentWeaponItemId)
  ) {
    return { ok: false, reason: "incompatible" };
  }

  if (selection?.itemIds.includes(itemId)) {
    const itemIds = selection.itemIds.filter((existing) => existing !== itemId);
    return {
      ok: true,
      selection:
        itemIds.length === 0
          ? null
          : { ...selection, itemIds },
    };
  }

  if (selection !== null && selection.itemIds.length >= 4) {
    return { ok: false, reason: "max_operands" };
  }

  const currentRows =
    selection?.itemIds.map((selectedId) =>
      rows.find(
        (row) =>
          row.attachmentItemId === selectedId &&
          row.weaponItemId === context.parentWeaponItemId
      )
    ) ?? [];
  if (currentRows.some((row) => row === undefined)) {
    return { ok: false, reason: "incompatible" };
  }
  if (
    !versionsMatch([
      ...currentRows.map((row) => row!.metricDefinitionVersion),
      candidate.metricDefinitionVersion,
    ])
  ) {
    return { ok: false, reason: "metric_version_mismatch" };
  }

  return {
    ok: true,
    selection: {
      kind: "attachment",
      platform: context.platform,
      playerName: context.playerName,
      parentWeaponItemId: context.parentWeaponItemId,
      itemIds: [...(selection?.itemIds ?? []), itemId],
    },
  };
}
