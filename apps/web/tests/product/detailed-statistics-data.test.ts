import { describe, expect, it } from "vitest";
import type {
  AttachmentAnalyticsCollection,
  RecentMatch,
  WeaponAnalyticsCollection,
} from "@/api/product";
import {
  buildAttachmentDenseRows,
  buildPlacementDistribution,
  buildPlacementPoints,
  buildWeaponDenseRows,
} from "@/api/statistics";

const provenance = {
  sample_size: 4,
  valid_match_count: 3,
  partial_match_count: 1,
  window_start: "2026-09-01T00:00:00+00:00",
  window_end: "2026-09-04T00:00:00+00:00",
  updated_at: "2026-09-13T00:00:00+00:00",
  parser_version: "1.0.0",
  metric_definition_version: "1.0.0",
};

const recentMatches = [
  {
    match_id: "match-newer",
    state: "ready",
    ended_at: "2026-09-04T00:00:00+00:00",
    placement: 2,
  },
  {
    match_id: "match-null-time",
    state: "partial",
    ended_at: null,
    placement: null,
  },
  {
    match_id: "match-older",
    state: "ready",
    ended_at: "2026-09-01T00:00:00+00:00",
    placement: 9,
  },
] satisfies RecentMatch[];

const weapons = {
  platform: "steam",
  player_name: "DensePlayer",
  state: "partial",
  pending_match_count: 0,
  provenance,
  weapons: [
    {
      provenance,
      weapon_item_id: "Item_Weapon_BerylM762_C",
      valid_match_count: 3,
      usage_match_count: 1,
      usage_rate: null,
      attack_count: 0,
      hit_count: 0,
      kills: 1,
      damage: 101.5,
      average_placement_when_used: null,
      top10_rate_when_used: null,
    },
    {
      provenance,
      weapon_item_id: "Item_Weapon_HK416_C",
      valid_match_count: 3,
      usage_match_count: 3,
      usage_rate: 1,
      attack_count: 0,
      hit_count: 0,
      kills: 4,
      damage: 450,
      average_placement_when_used: 4.5,
      top10_rate_when_used: 0.75,
    },
  ],
} satisfies WeaponAnalyticsCollection;

const attachments = {
  platform: "steam",
  player_name: "DensePlayer",
  weapon_item_id: "Item_Weapon_HK416_C",
  state: "partial",
  pending_match_count: 0,
  provenance,
  attachments: [
    {
      provenance,
      weapon_item_id: "Item_Weapon_HK416_C",
      attachment_item_id: "Item_Attach_Weapon_Lower_VerticalForeGrip_C",
      attachment_usage_match_count: 2,
      weapon_usage_match_count: 3,
      attachment_usage_rate: 2 / 3,
      average_placement_when_used: 5,
      top10_rate_when_used: null,
    },
  ],
} satisfies AttachmentAnalyticsCollection;

describe("Phase 7 detailed statistics data boundary", () => {
  it("uses the generated recent-match contract without inventing missing placement data", () => {
    const points = buildPlacementPoints(recentMatches);

    expect(points).toEqual([
      {
        matchId: "match-older",
        endedAt: "2026-09-01T00:00:00+00:00",
        placement: 9,
        sourceIndex: 2,
      },
      {
        matchId: "match-newer",
        endedAt: "2026-09-04T00:00:00+00:00",
        placement: 2,
        sourceIndex: 0,
      },
      {
        matchId: "match-null-time",
        endedAt: null,
        placement: null,
        sourceIndex: 1,
      },
    ]);
  });

  it("builds an observed recent-placement distribution without inventing null placements", () => {
    const distribution = buildPlacementDistribution([
      ...recentMatches,
      {
        match_id: "match-another-top2",
        state: "ready",
        ended_at: "2026-09-03T00:00:00+00:00",
        placement: 2,
      },
    ]);

    expect(distribution).toEqual([
      { placement: 2, count: 2 },
      { placement: 9, count: 1 },
    ]);
  });

  it("copies the complete frozen weapon metric and provenance fields verbatim", () => {
    const rows = buildWeaponDenseRows(weapons);

    expect(rows).toEqual([
      {
        weaponItemId: "Item_Weapon_HK416_C",
        usageMatchCount: 3,
        validMatchCount: 3,
        usageRate: 1,
        kills: 4,
        damage: 450,
        averagePlacementWhenUsed: 4.5,
        top10RateWhenUsed: 0.75,
        parserVersion: "1.0.0",
        metricDefinitionVersion: "1.0.0",
      },
      {
        weaponItemId: "Item_Weapon_BerylM762_C",
        usageMatchCount: 1,
        validMatchCount: 3,
        usageRate: null,
        kills: 1,
        damage: 101.5,
        averagePlacementWhenUsed: null,
        top10RateWhenUsed: null,
        parserVersion: "1.0.0",
        metricDefinitionVersion: "1.0.0",
      },
    ]);
  });

  it("copies the complete frozen attachment metric and provenance fields verbatim", () => {
    const rows = buildAttachmentDenseRows(attachments);

    expect(rows).toEqual([
      {
        weaponItemId: "Item_Weapon_HK416_C",
        attachmentItemId: "Item_Attach_Weapon_Lower_VerticalForeGrip_C",
        attachmentUsageMatchCount: 2,
        weaponUsageMatchCount: 3,
        attachmentUsageRate: 2 / 3,
        averagePlacementWhenUsed: 5,
        top10RateWhenUsed: null,
        parserVersion: "1.0.0",
        metricDefinitionVersion: "1.0.0",
      },
    ]);
  });
});
