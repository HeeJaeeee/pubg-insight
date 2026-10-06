/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, within } from "../helpers/render";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AttachmentAnalyticsCollection,
  PlayerSummary,
  RecentMatch,
  WeaponAnalyticsCollection,
} from "@/api/product";
import type { ComparisonSelection } from "@/api/statistics";
import { SavedComparisonActions } from "@/ui/statistics/SavedComparisonActions";
import { DenseStatisticsView } from "@/ui/statistics";

const baseProvenance = {
  sample_size: 4,
  valid_match_count: 3,
  partial_match_count: 1,
  window_start: "2026-09-01T00:00:00+00:00",
  window_end: "2026-09-04T00:00:00+00:00",
  updated_at: "2026-09-13T09:00:00+00:00",
  parser_version: "1.0.0",
  metric_definition_version: "1.0.0",
};

const basePlayer: PlayerSummary = {
  platform: "steam",
  account_id: "account.phase7.state",
  player_name: "StatePlayer",
  state: "ready",
  discovered_match_count: 4,
  ready_match_count: 4,
  partial_match_count: 0,
  updated_at: baseProvenance.updated_at,
};

const baseMatches: RecentMatch[] = [
  {
    match_id: "match-a",
    state: "ready",
    ended_at: "2026-09-04T00:00:00+00:00",
    placement: 2,
  },
  {
    match_id: "match-b",
    state: "ready",
    ended_at: "2026-09-03T00:00:00+00:00",
    placement: 9,
  },
];

const baseWeapons: WeaponAnalyticsCollection = {
  platform: "steam",
  player_name: "StatePlayer",
  state: "ready",
  pending_match_count: 0,
  provenance: baseProvenance,
  weapons: [
    {
      provenance: baseProvenance,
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
    {
      provenance: baseProvenance,
      weapon_item_id: "Item_Weapon_AWM_C",
      valid_match_count: 3,
      usage_match_count: 1,
      usage_rate: 1 / 3,
      attack_count: 0,
      hit_count: 0,
      kills: 1,
      damage: 120,
      average_placement_when_used: 2,
      top10_rate_when_used: 1,
    },
  ],
};

const baseWeaponRows = baseWeapons.weapons ?? [];

const baseAttachments: AttachmentAnalyticsCollection = {
  platform: "steam",
  player_name: "StatePlayer",
  weapon_item_id: "Item_Weapon_HK416_C",
  state: "ready",
  pending_match_count: 0,
  provenance: baseProvenance,
  attachments: [
    {
      provenance: baseProvenance,
      weapon_item_id: "Item_Weapon_HK416_C",
      attachment_item_id: "Item_Attach_Weapon_Lower_Foregrip_C",
      attachment_usage_match_count: 2,
      weapon_usage_match_count: 3,
      attachment_usage_rate: 2 / 3,
      average_placement_when_used: 4,
      top10_rate_when_used: 1,
    },
  ],
};

interface RenderOptions {
  player?: PlayerSummary;
  matches?: RecentMatch[];
  weapons?: WeaponAnalyticsCollection;
  attachments?: AttachmentAnalyticsCollection;
  selectedWeaponId?: string | null;
  comparisonSelection?: ComparisonSelection;
  comparisonMessage?: string | null;
}

function renderDense(options: RenderOptions = {}) {
  render(
    <DenseStatisticsView
      player={options.player ?? basePlayer}
      matches={options.matches ?? baseMatches}
      weapons={options.weapons ?? baseWeapons}
      attachments={options.attachments ?? baseAttachments}
      selectedWeaponId={
        options.selectedWeaponId === undefined
          ? "Item_Weapon_HK416_C"
          : options.selectedWeaponId
      }
      onSelectWeapon={vi.fn()}
      comparisonSelection={options.comparisonSelection ?? null}
      onToggleComparison={vi.fn()}
      onClearComparison={vi.fn()}
      comparisonMessage={options.comparisonMessage}
    />
  );
}

afterEach(() => cleanup());

describe("Phase 7 dense/comparison explicit state matrix", () => {
  it("shows pending analytics explicitly without replacing the dense context", () => {
    renderDense({
      player: { ...basePlayer, state: "pending" },
      weapons: { ...baseWeapons, state: "pending" },
    });

    expect(screen.getByText("전적 데이터를 불러오는 중")).toBeDefined();
    expect(screen.getByText("분석 기준").closest("details")).not.toBeNull();
  });

  it("keeps usable partial analytics visible with an explicit partial state", () => {
    renderDense({
      player: { ...basePlayer, state: "partial", partial_match_count: 1 },
      weapons: { ...baseWeapons, state: "partial" },
    });

    expect(screen.getByText(/일부 경기 기록이 아직 준비되지 않았습니다/)).toBeDefined();
    expect(screen.getByRole("table", { name: "무기 상세 통계" })).toBeDefined();
  });

  it("keeps usable stale analytics visible with an explicit stale state", () => {
    renderDense({
      player: { ...basePlayer, state: "stale" },
      weapons: { ...baseWeapons, state: "stale" },
    });

    expect(screen.getByText("최신 기록을 확인하지 못했습니다.")).toBeDefined();
    expect(screen.getByRole("table", { name: "무기 상세 통계" })).toBeDefined();
  });

  it("shows an explicit empty recent-match state instead of an empty chart shell", () => {
    renderDense({ matches: [] });

    expect(screen.getByText(/최근 경기.*없/)).toBeDefined();
    expect(screen.queryByRole("img", { name: "최근 경기 배치 추이" })).toBeNull();
  });

  it("shows an explicit empty weapon state instead of an empty table body", () => {
    renderDense({
      weapons: { ...baseWeapons, weapons: [] },
      selectedWeaponId: null,
      attachments: undefined,
    });

    expect(screen.getByText(/무기 분석 데이터가 없습니다/)).toBeDefined();
    expect(screen.queryByRole("table", { name: "무기 상세 통계" })).toBeNull();
  });

  it("keeps the existing selected-weapon empty attachment state explicit", () => {
    renderDense({
      attachments: { ...baseAttachments, attachments: [] },
    });

    expect(screen.getByText("선택한 무기의 파츠 분석 데이터가 없습니다.")).toBeDefined();
  });

  it("marks a sparse sample explicitly while preserving its rows", () => {
    const sparseProvenance = {
      ...baseProvenance,
      sample_size: 1,
      valid_match_count: 1,
      partial_match_count: 0,
      window_start: "2026-09-04T00:00:00+00:00",
    };
    renderDense({
      matches: baseMatches.slice(0, 1),
      weapons: {
        ...baseWeapons,
        provenance: sparseProvenance,
        weapons: baseWeaponRows.map((weapon) => ({
          ...weapon,
          provenance: sparseProvenance,
          valid_match_count: 1,
        })),
      },
    });

    expect(screen.getByText("분석할 경기 수가 적습니다.")).toBeDefined();
    expect(screen.getByRole("table", { name: "무기 상세 통계" })).toBeDefined();
  });

  it("preserves null denominator metrics without exposing internal unknown IDs", () => {
    const unknownWeapons: WeaponAnalyticsCollection = {
      ...baseWeapons,
      weapons: [
        {
          ...baseWeaponRows[0]!,
          weapon_item_id: "Item_Weapon_NotMapped_C",
          usage_rate: null,
          attack_count: 0,
          hit_count: 0,
          average_placement_when_used: null,
          top10_rate_when_used: null,
        },
      ],
    };
    renderDense({
      weapons: unknownWeapons,
      selectedWeaponId: "Item_Weapon_NotMapped_C",
      attachments: undefined,
    });

    const table = screen.getByRole("table", { name: "무기 상세 통계" });
    expect(within(table).getByText("알 수 없는 무기")).toBeDefined();
    expect(table.textContent).not.toMatch(/Item_Weapon_NotMapped_C|UNKNOWN/i);
    expect(within(table).getAllByText("—").length).toBeGreaterThanOrEqual(3);
  });

  it("explains the fewer-than-two comparison state", () => {
    renderDense({
      comparisonSelection: {
        kind: "weapon",
        platform: "steam",
        playerName: "StatePlayer",
        itemIds: ["Item_Weapon_HK416_C"],
      },
    });

    expect(
      screen.getByText("같은 종류의 항목을 한 개 더 선택하면 비교표가 표시됩니다.")
    ).toBeDefined();
  });

  it.each([
    "같은 플레이어의 같은 분석 종류만 비교할 수 있습니다.",
    "비교는 최대 4개까지 선택할 수 있습니다.",
    "분석 정의 버전이 다른 항목은 비교할 수 없습니다.",
  ])("keeps public data visible for comparison selection failure: %s", (message) => {
    renderDense({ comparisonMessage: message });

    expect(screen.getByText(message)).toBeDefined();
    expect(screen.getByRole("table", { name: "무기 상세 통계" })).toBeDefined();
  });

  it("shows an explicit recovery state when a selected comparison operand disappears after refresh", () => {
    renderDense({
      weapons: {
        ...baseWeapons,
        weapons: baseWeaponRows.slice(0, 1),
      },
      comparisonSelection: {
        kind: "weapon",
        platform: "steam",
        playerName: "StatePlayer",
        itemIds: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
      },
    });

    expect(screen.getByText(/비교.*항목.*현재 분석 데이터.*사라/)).toBeDefined();
    expect(screen.queryByRole("table", { name: "무기 비교" })).toBeNull();
    expect(screen.getByRole("table", { name: "무기 상세 통계" })).toBeDefined();
  });

  it("keeps public comparison usable signed out and isolates persistence failure", () => {
    render(
      <SavedComparisonActions
        isAuthenticated={false}
        selection={{
          kind: "weapon",
          platform: "steam",
          playerName: "StatePlayer",
          itemIds: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
        }}
        accountId="account.phase7.state"
        savedComparisons={[]}
        onSave={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onApply={vi.fn()}
      />
    );
    expect(screen.getByText(/비교는 로그인 없이 사용할 수 있습니다/)).toBeDefined();
    cleanup();

    render(
      <SavedComparisonActions
        isAuthenticated
        selection={{
          kind: "weapon",
          platform: "steam",
          playerName: "StatePlayer",
          itemIds: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
        }}
        accountId="account.phase7.state"
        savedComparisons={[]}
        error="저장에 실패했습니다."
        onSave={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onApply={vi.fn()}
      />
    );
    expect(screen.getByRole("status").textContent).toContain("저장에 실패했습니다.");
    expect(screen.getByRole("button", { name: "비교 저장" })).toBeDefined();
  });
});
