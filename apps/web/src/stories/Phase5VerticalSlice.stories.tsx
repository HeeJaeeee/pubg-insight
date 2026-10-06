import type { Meta, StoryFn } from "@storybook/nextjs-vite";
import { useState } from "react";
import {
  PlayerSearchForm,
  PlayerVerticalSlice,
} from "@/ui/product";
import type {
  AttachmentAnalyticsCollection,
  PlayerSummary,
  RecentMatch,
  WeaponAnalyticsCollection,
} from "@/api/product";

const meta: Meta = {
  title: "Phase 5/Vertical Slice",
  parameters: {
    nextjs: {
      appDirectory: true,
    },
    docs: {
      description: {
        component:
          "Phase 5 Production Vertical Slice Storybook State Matrix. Covers all deterministic product flow states across 390/1024/1440, Dark/Light, and reduced motion.",
      },
    },
  },
};

export default meta;

// Deterministic Fixtures
const SAMPLE_PROVENANCE = {
  sample_size: 32,
  valid_match_count: 29,
  partial_match_count: 3,
  window_start: "2026-01-01T00:00:00Z",
  window_end: "2026-01-02T00:00:00Z",
  updated_at: "2026-09-12T12:00:00Z",
  parser_version: "1.0.0",
  metric_definition_version: "1.0.0",
};

const READY_PLAYER: PlayerSummary = {
  platform: "steam",
  player_name: "WiskyNINJA",
  state: "ready",
  discovered_match_count: 32,
  ready_match_count: 29,
  partial_match_count: 3,
  updated_at: "2026-09-12T12:00:00Z",
};

const DETERMINISTIC_MATCHES: readonly RecentMatch[] = [
  {
    match_id: "match-01-ready-win",
    state: "ready",
    ended_at: "2026-01-02T00:30:00Z",
    placement: 1,
  },
  {
    match_id: "match-02-ready-top3",
    state: "ready",
    ended_at: "2026-01-02T00:00:00Z",
    placement: 3,
  },
  {
    match_id: "match-03-partial-drop",
    state: "partial",
    ended_at: "2026-01-01T23:30:00Z",
    placement: 18,
  },
  {
    match_id: "match-04-ready-mid",
    state: "ready",
    ended_at: "2026-01-01T23:00:00Z",
    placement: 8,
  },
];

const DETERMINISTIC_WEAPONS: WeaponAnalyticsCollection = {
  platform: "steam",
  player_name: "WiskyNINJA",
  state: "ready",
  pending_match_count: 0,
  provenance: SAMPLE_PROVENANCE,
  weapons: [
    {
      provenance: SAMPLE_PROVENANCE,
      weapon_item_id: "Item_Weapon_HK416_C",
      valid_match_count: 29,
      usage_match_count: 22,
      usage_rate: 0.7586,
      attack_count: 0,
      hit_count: 0,
      kills: 34,
      damage: 4250.5,
      average_placement_when_used: 4.2,
      top10_rate_when_used: 0.8182,
    },
    {
      provenance: SAMPLE_PROVENANCE,
      weapon_item_id: "Item_Weapon_SCAR-L_C",
      valid_match_count: 29,
      usage_match_count: 12,
      usage_rate: 0.4138,
      attack_count: 0,
      hit_count: 0,
      kills: 14,
      damage: 1890.0,
      average_placement_when_used: 6.8,
      top10_rate_when_used: 0.5833,
    },
    {
      provenance: SAMPLE_PROVENANCE,
      weapon_item_id: "Item_Weapon_AWM_C",
      valid_match_count: 29,
      usage_match_count: 5,
      usage_rate: 0.1724,
      attack_count: 0,
      hit_count: 0,
      kills: 9,
      damage: 1120.0,
      average_placement_when_used: 2.4,
      top10_rate_when_used: 1.0,
    },
  ],
};

const DETERMINISTIC_ATTACHMENTS_M416: AttachmentAnalyticsCollection = {
  platform: "steam",
  player_name: "WiskyNINJA",
  weapon_item_id: "Item_Weapon_HK416_C",
  state: "ready",
  pending_match_count: 0,
  provenance: SAMPLE_PROVENANCE,
  attachments: [
    {
      provenance: SAMPLE_PROVENANCE,
      weapon_item_id: "Item_Weapon_HK416_C",
      attachment_item_id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
      attachment_usage_match_count: 18,
      weapon_usage_match_count: 22,
      attachment_usage_rate: 0.8182,
      average_placement_when_used: 3.9,
      top10_rate_when_used: 0.8333,
    },
    {
      provenance: SAMPLE_PROVENANCE,
      weapon_item_id: "Item_Weapon_HK416_C",
      attachment_item_id: "Item_Attach_Weapon_Lower_Foregrip_C",
      attachment_usage_match_count: 15,
      weapon_usage_match_count: 22,
      attachment_usage_rate: 0.6818,
      average_placement_when_used: 4.1,
      top10_rate_when_used: 0.8,
    },
    {
      provenance: SAMPLE_PROVENANCE,
      weapon_item_id: "Item_Weapon_HK416_C",
      attachment_item_id: "Item_Attach_Weapon_Magazine_Extended_Large_C",
      attachment_usage_match_count: 20,
      weapon_usage_match_count: 22,
      attachment_usage_rate: 0.9091,
      average_placement_when_used: 4.0,
      top10_rate_when_used: 0.85,
    },
  ],
};

// 1. Initial Search Form Story
export const InitialSearch: StoryFn = () => (
  <div style={{ maxWidth: "720px", margin: "40px auto" }}>
    <PlayerSearchForm defaultPlatform="steam" defaultPlayerName="" />
  </div>
);
InitialSearch.parameters = {
  docs: { description: { story: "초기 검색 폼 — 플랫폼 선택 및 닉네임 입력 대기 상태" } },
};

// 2. Full Ready Slice Story with Interactive Selection
export const ReadySlice: StoryFn = () => {
  const [selectedWeaponId, setSelectedWeaponId] = useState("Item_Weapon_HK416_C");
  const [selectedAttachmentId, setSelectedAttachmentId] = useState<string | undefined>(
    "Item_Attach_Weapon_Muzzle_Compensator_Large_C"
  );
  return (
    <div style={{ padding: "var(--space-4)" }}>
      <PlayerVerticalSlice
        player={READY_PLAYER}
        matches={DETERMINISTIC_MATCHES}
        weapons={DETERMINISTIC_WEAPONS}
        attachments={DETERMINISTIC_ATTACHMENTS_M416}
        selectedWeaponId={selectedWeaponId}
        selectedAttachmentId={selectedAttachmentId}
        onSelectWeapon={(wId) => {
          setSelectedWeaponId(wId);
          setSelectedAttachmentId(undefined);
        }}
        onSelectAttachment={setSelectedAttachmentId}
        matchHref={(matchId) =>
          "/players/steam/WiskyNINJA/matches/" + encodeURIComponent(matchId)
        }
      />
    </div>
  );
};
ReadySlice.parameters = {
  docs: {
    description: {
      story:
        "정상 준비(Ready) 상태 — 플레이어 요약, 최근 경기 레일, 무기 분석 및 선택된 파츠 레일, 분석 출처가 온전히 렌더링된 완전한 슬라이스",
    },
  },
};

// 3. Pending Discovery Story
export const PendingDiscovery: StoryFn = () => {
  const pendingPlayer: PlayerSummary = {
    platform: "steam",
    player_name: "WiskyNINJA",
    state: "pending",
    discovered_match_count: 32,
    ready_match_count: 0,
    partial_match_count: 0,
    updated_at: "2026-09-12T12:00:00Z",
  };

  return (
    <div style={{ padding: "var(--space-4)" }}>
      <PlayerVerticalSlice player={pendingPlayer} />
    </div>
  );
};
PendingDiscovery.parameters = {
  docs: {
    description: {
      story:
        "수집/분석 대기(Pending) 상태 — 새로운 플레이어 탐색 후 최근 경기 분석이 백그라운드에서 진행 중인 상태",
    },
  },
};

// 4. Partial Data Story
export const PartialData: StoryFn = () => {
  const partialPlayer: PlayerSummary = {
    platform: "steam",
    player_name: "WiskyNINJA",
    state: "partial",
    discovered_match_count: 32,
    ready_match_count: 24,
    partial_match_count: 8,
    updated_at: "2026-09-12T12:00:00Z",
  };

  return (
    <div style={{ padding: "var(--space-4)" }}>
      <PlayerVerticalSlice
        player={partialPlayer}
        matches={DETERMINISTIC_MATCHES}
        weapons={DETERMINISTIC_WEAPONS}
        attachments={DETERMINISTIC_ATTACHMENTS_M416}
        selectedWeaponId="Item_Weapon_HK416_C"
      />
    </div>
  );
};
PartialData.parameters = {
  docs: {
    description: {
      story:
        "부분 분석(Partial) 상태 — 텔레메트리 누락 또는 일부 처리 중인 경기가 포함된 상태",
    },
  },
};

// 5. Stale Fallback Story
export const StaleFallback: StoryFn = () => {
  const stalePlayer: PlayerSummary = {
    platform: "steam",
    player_name: "WiskyNINJA",
    state: "stale",
    discovered_match_count: 32,
    ready_match_count: 29,
    partial_match_count: 3,
    updated_at: "2026-09-11T12:00:00Z",
  };

  return (
    <div style={{ padding: "var(--space-4)" }}>
      <PlayerVerticalSlice
        player={stalePlayer}
        matches={DETERMINISTIC_MATCHES}
        weapons={DETERMINISTIC_WEAPONS}
        attachments={DETERMINISTIC_ATTACHMENTS_M416}
        selectedWeaponId="Item_Weapon_HK416_C"
      />
    </div>
  );
};
StaleFallback.parameters = {
  docs: {
    description: {
      story:
        "캐시 만료/이전 데이터(Stale) 상태 — 갱신 실패 시 기존 데이터와 함께 안내 고지 표시",
    },
  },
};

// 6. Player Not Found Story
export const NotFound: StoryFn = () => (
  <div style={{ padding: "var(--space-4)" }}>
    <PlayerVerticalSlice
      error={{
        code: "PLAYER_NOT_FOUND",
        message: "요청하신 플레이어 정보를 찾을 수 없습니다. 닉네임과 플랫폼을 확인해 주세요.",
      }}
      platform="steam"
      playerName="NonExistentUser"
    />
  </div>
);
NotFound.parameters = {
  docs: {
    description: {
      story: "플레이어 미발견(PLAYER_NOT_FOUND) 상태 — 오류 고지 및 재검색 유도",
    },
  },
};

// 7. Unknown Weapon ID Story (Fallback Render, No Crash, No Fake Imagery)
export const UnknownWeapon: StoryFn = () => {
  const unknownWeapons: WeaponAnalyticsCollection = {
    platform: "steam",
    player_name: "WiskyNINJA",
    state: "ready",
    pending_match_count: 0,
    provenance: SAMPLE_PROVENANCE,
    weapons: [
      {
        provenance: SAMPLE_PROVENANCE,
        weapon_item_id: "Item_Weapon_CustomUnknownGun_C",
        valid_match_count: 5,
        usage_match_count: 5,
        usage_rate: 1.0,
        attack_count: 0,
        hit_count: 0,
        kills: 8,
        damage: 980.0,
        average_placement_when_used: 2.0,
        top10_rate_when_used: 0.8,
      },
    ],
  };

  return (
    <div style={{ padding: "var(--space-4)" }}>
      <PlayerVerticalSlice
        player={READY_PLAYER}
        matches={DETERMINISTIC_MATCHES}
        weapons={unknownWeapons}
        selectedWeaponId="Item_Weapon_CustomUnknownGun_C"
      />
    </div>
  );
};
UnknownWeapon.parameters = {
  docs: {
    description: {
      story:
        "미등록/알 수 없는 무기(Unknown ID) 상태 — 에셋이 없는 무기도 크래시 없이 원본 ID 및 UNKNOWN 텍스트로 안정적 렌더링",
    },
  },
};

// 8. No Attachments Evidence Story
export const NoAttachments: StoryFn = () => {
  const emptyAttachments: AttachmentAnalyticsCollection = {
    platform: "steam",
    player_name: "WiskyNINJA",
    weapon_item_id: "Item_Weapon_HK416_C",
    state: "ready",
    pending_match_count: 0,
    provenance: SAMPLE_PROVENANCE,
    attachments: [],
  };

  return (
    <div style={{ padding: "var(--space-4)" }}>
      <PlayerVerticalSlice
        player={READY_PLAYER}
        matches={DETERMINISTIC_MATCHES}
        weapons={DETERMINISTIC_WEAPONS}
        attachments={emptyAttachments}
        selectedWeaponId="Item_Weapon_HK416_C"
      />
    </div>
  );
};
NoAttachments.parameters = {
  docs: {
    description: {
      story:
        "파츠 기록 없음(No Attachments) 상태 — 해당 무기에 부착된 파츠 기록이 없을 때 '장착된 파츠 기록이 없습니다' 안내",
    },
  },
};
