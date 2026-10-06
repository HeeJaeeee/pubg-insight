import type { Meta, StoryFn } from "@storybook/nextjs-vite";
import { useState } from "react";
import type {
  AttachmentAnalyticsCollection,
  PlayerSummary,
  RecentMatch,
  WeaponAnalyticsCollection,
} from "@/api/product";
import type { ComparisonSelection } from "@/api/statistics";
import { DenseStatisticsView } from "@/ui/statistics";

const readyProvenance = {
  sample_size: 32,
  valid_match_count: 32,
  partial_match_count: 0,
  window_start: "2026-08-04T00:00:00Z",
  window_end: "2026-09-04T00:00:00Z",
  updated_at: "2026-09-13T09:00:00Z",
  parser_version: "1.0.0",
  metric_definition_version: "1.0.0",
};

const basePlayer: PlayerSummary = {
  platform: "steam",
  account_id: "account.phase7.story",
  player_name: "DensePlayer",
  state: "ready",
  discovered_match_count: 32,
  ready_match_count: 32,
  partial_match_count: 0,
  updated_at: readyProvenance.updated_at,
};

const baseMatches: RecentMatch[] = Array.from({ length: 32 }, (_, index) => ({
  match_id: `match-${String(index + 1).padStart(2, "0")}`,
  state: "ready" as const,
  ended_at: new Date(Date.UTC(2026, 7, 4 + index)).toISOString(),
  placement: ((index * 7) % 24) + 1,
}));

const baseWeapons: WeaponAnalyticsCollection = {
  platform: "steam",
  player_name: "DensePlayer",
  state: "ready",
  pending_match_count: 0,
  provenance: readyProvenance,
  weapons: [
    {
      provenance: readyProvenance,
      weapon_item_id: "Item_Weapon_HK416_C",
      valid_match_count: 32,
      usage_match_count: 24,
      usage_rate: 0.75,
      attack_count: 0,
      hit_count: 0,
      kills: 19,
      damage: 2412.5,
      average_placement_when_used: 7.2,
      top10_rate_when_used: 0.63,
    },
    {
      provenance: readyProvenance,
      weapon_item_id: "Item_Weapon_AWM_C",
      valid_match_count: 32,
      usage_match_count: 9,
      usage_rate: 9 / 32,
      attack_count: 0,
      hit_count: 0,
      kills: 8,
      damage: 1024,
      average_placement_when_used: 4.8,
      top10_rate_when_used: 0.78,
    },
    {
      provenance: readyProvenance,
      weapon_item_id: "Item_Weapon_SCAR-L_C",
      valid_match_count: 32,
      usage_match_count: 14,
      usage_rate: 14 / 32,
      attack_count: 0,
      hit_count: 0,
      kills: 10,
      damage: 1386,
      average_placement_when_used: 8.1,
      top10_rate_when_used: 0.57,
    },
    {
      provenance: readyProvenance,
      weapon_item_id: "Item_Weapon_UnknownBurst_C",
      valid_match_count: 32,
      usage_match_count: 5,
      usage_rate: 5 / 32,
      attack_count: 0,
      hit_count: 0,
      kills: 2,
      damage: 288,
      average_placement_when_used: 11.4,
      top10_rate_when_used: 0.4,
    },
  ],
};

const baseAttachments: AttachmentAnalyticsCollection = {
  platform: "steam",
  player_name: "DensePlayer",
  weapon_item_id: "Item_Weapon_HK416_C",
  state: "ready",
  pending_match_count: 0,
  provenance: readyProvenance,
  attachments: [
    {
      provenance: readyProvenance,
      weapon_item_id: "Item_Weapon_HK416_C",
      attachment_item_id: "Item_Attach_Weapon_Lower_Foregrip_C",
      attachment_usage_match_count: 18,
      weapon_usage_match_count: 24,
      attachment_usage_rate: 0.75,
      average_placement_when_used: 6.1,
      top10_rate_when_used: 0.61,
    },
  ],
};

const meta: Meta = {
  title: "Phase 7/Detailed Statistics",
  parameters: {
    nextjs: { appDirectory: true },
  },
};

export default meta;

interface StoryViewProps {
  player?: PlayerSummary;
  matches?: RecentMatch[];
  weapons?: WeaponAnalyticsCollection;
  attachments?: AttachmentAnalyticsCollection;
  comparisonSelection?: ComparisonSelection;
}

function StoryView({
  player = basePlayer,
  matches = baseMatches,
  weapons = baseWeapons,
  attachments = baseAttachments,
  comparisonSelection = null,
}: StoryViewProps) {
  const [selectedWeaponId, setSelectedWeaponId] = useState<string | null>(
    weapons.weapons?.[0]?.weapon_item_id ?? null
  );

  return (
    <div style={{ width: "100%", padding: "var(--space-4)", boxSizing: "border-box" }}>
      <DenseStatisticsView
        player={player}
        matches={matches}
        weapons={weapons}
        attachments={
          attachments.weapon_item_id === selectedWeaponId ? attachments : undefined
        }
        selectedWeaponId={selectedWeaponId}
        onSelectWeapon={setSelectedWeaponId}
        comparisonSelection={comparisonSelection}
        onToggleComparison={() => undefined}
        onClearComparison={() => undefined}
      />
    </div>
  );
}

export const Ready: StoryFn = () => <StoryView />;

export const Sparse: StoryFn = () => (
  <StoryView
    player={{
      ...basePlayer,
      discovered_match_count: 1,
      ready_match_count: 1,
    }}
    matches={[baseMatches[0]!]}
    weapons={{
      ...baseWeapons,
      provenance: {
        ...readyProvenance,
        sample_size: 1,
        valid_match_count: 1,
        window_start: baseMatches[0]!.ended_at ?? null,
        window_end: baseMatches[0]!.ended_at ?? null,
      },
      weapons: [
        {
          ...baseWeapons.weapons![0]!,
          provenance: {
            ...readyProvenance,
            sample_size: 1,
            valid_match_count: 1,
            window_start: baseMatches[0]!.ended_at ?? null,
            window_end: baseMatches[0]!.ended_at ?? null,
          },
          valid_match_count: 1,
          usage_match_count: 1,
        },
      ],
    }}
    attachments={{
      ...baseAttachments,
      provenance: {
        ...readyProvenance,
        sample_size: 1,
        valid_match_count: 1,
        window_start: baseMatches[0]!.ended_at ?? null,
        window_end: baseMatches[0]!.ended_at ?? null,
      },
      attachments: [],
    }}
  />
);

export const Partial: StoryFn = () => {
  const partialProvenance = {
    ...readyProvenance,
    valid_match_count: 28,
    partial_match_count: 4,
  };
  return (
    <StoryView
      player={{
        ...basePlayer,
        state: "partial",
        ready_match_count: 28,
        partial_match_count: 4,
      }}
      matches={[
        ...baseMatches.slice(0, 28),
        ...Array.from({ length: 4 }, (_, index) => ({
          match_id: `match-partial-${index + 1}`,
          state: "partial" as const,
          ended_at: null,
          placement: null,
        })),
      ]}
      weapons={{
        ...baseWeapons,
        state: "partial",
        provenance: partialProvenance,
        weapons: baseWeapons.weapons?.map((weapon) => ({
          ...weapon,
          provenance: partialProvenance,
          valid_match_count: 28,
        })),
      }}
      attachments={{
        ...baseAttachments,
        state: "partial",
        provenance: partialProvenance,
      }}
    />
  );
};

export const UnknownItems: StoryFn = () => (
  <StoryView
    weapons={{
      ...baseWeapons,
      weapons: [
        {
          ...baseWeapons.weapons![0]!,
          weapon_item_id: "Item_Weapon_UnknownLaser_C",
        },
      ],
    }}
    attachments={{
      ...baseAttachments,
      weapon_item_id: "Item_Weapon_UnknownLaser_C",
      attachments: [
        {
          ...baseAttachments.attachments![0]!,
          weapon_item_id: "Item_Weapon_UnknownLaser_C",
          attachment_item_id: "Item_Attach_Weapon_ProtoScope_99_C",
        },
      ],
    }}
  />
);

export const NullMetrics: StoryFn = () => (
  <StoryView
    weapons={{
      ...baseWeapons,
      weapons: [
        {
          ...baseWeapons.weapons![0]!,
          usage_rate: null,
          attack_count: 0,
          hit_count: 0,
          average_placement_when_used: null,
          top10_rate_when_used: null,
        },
      ],
    }}
    attachments={{
      ...baseAttachments,
      attachments: [
        {
          ...baseAttachments.attachments![0]!,
          attachment_usage_rate: null,
          average_placement_when_used: null,
          top10_rate_when_used: null,
        },
      ],
    }}
  />
);

export const ComparisonFourOperands: StoryFn = () => (
  <StoryView
    comparisonSelection={{
      kind: "weapon",
      platform: "steam",
      playerName: "DensePlayer",
      itemIds: [
        "Item_Weapon_HK416_C",
        "Item_Weapon_AWM_C",
        "Item_Weapon_SCAR-L_C",
        "Item_Weapon_UnknownBurst_C",
      ],
    }}
  />
);

export const UnknownNullRepresentative: StoryFn = () => (
  <StoryView
    weapons={{
      ...baseWeapons,
      weapons: [
        {
          ...baseWeapons.weapons![3]!,
          usage_rate: null,
          attack_count: 0,
          hit_count: 0,
          average_placement_when_used: null,
          top10_rate_when_used: null,
        },
      ],
    }}
    attachments={{
      ...baseAttachments,
      weapon_item_id: "Item_Weapon_UnknownBurst_C",
      attachments: [
        {
          ...baseAttachments.attachments![0]!,
          weapon_item_id: "Item_Weapon_UnknownBurst_C",
          attachment_item_id: "Item_Attach_Weapon_UnknownPrototype_C",
          attachment_usage_rate: null,
          average_placement_when_used: null,
          top10_rate_when_used: null,
        },
      ],
    }}
  />
);
