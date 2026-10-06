/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen, within } from "../helpers/render";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AttachmentAnalyticsCollection,
  PlayerSummary,
  RecentMatch,
  WeaponAnalyticsCollection,
} from "@/api/product";
import { DenseStatisticsView } from "@/ui/statistics";

const provenance = {
  sample_size: 4,
  valid_match_count: 3,
  partial_match_count: 1,
  window_start: "2026-09-01T00:00:00+00:00",
  window_end: "2026-09-04T00:00:00+00:00",
  updated_at: "2026-09-13T09:00:00+00:00",
  parser_version: "1.0.0",
  metric_definition_version: "1.0.0",
};

const player: PlayerSummary = {
  platform: "steam",
  account_id: "account.phase7",
  player_name: "DensePlayer",
  state: "partial",
  discovered_match_count: 4,
  ready_match_count: 3,
  partial_match_count: 1,
  updated_at: provenance.updated_at,
};

const matches: RecentMatch[] = [
  {
    match_id: "match-newer",
    state: "ready",
    ended_at: "2026-09-04T00:00:00+00:00",
    placement: 2,
  },
  {
    match_id: "match-null",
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
];

const weapons: WeaponAnalyticsCollection = {
  platform: "steam",
  player_name: "DensePlayer",
  state: "partial",
  pending_match_count: 0,
  provenance,
  weapons: [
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
    {
      provenance,
      weapon_item_id: "Item_Weapon_UnknownLaser_C",
      valid_match_count: 3,
      usage_match_count: 1,
      usage_rate: null,
      attack_count: 0,
      hit_count: 0,
      kills: 1,
      damage: 50,
      average_placement_when_used: null,
      top10_rate_when_used: null,
    },
  ],
};

const attachments: AttachmentAnalyticsCollection = {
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
      attachment_item_id: "Item_Attach_Weapon_Lower_Foregrip_C",
      attachment_usage_match_count: 2,
      weapon_usage_match_count: 3,
      attachment_usage_rate: 2 / 3,
      average_placement_when_used: 5,
      top10_rate_when_used: 0.5,
    },
    {
      provenance,
      weapon_item_id: "Item_Weapon_HK416_C",
      attachment_item_id: "Item_Attach_Weapon_ProtoScope_99_C",
      attachment_usage_match_count: 1,
      weapon_usage_match_count: 3,
      attachment_usage_rate: null,
      average_placement_when_used: null,
      top10_rate_when_used: null,
    },
  ],
};

afterEach(() => cleanup());

function renderDense(onSelectWeapon = vi.fn()) {
  render(
    <DenseStatisticsView
      player={player}
      matches={matches}
      weapons={weapons}
      attachments={attachments}
      selectedWeaponId="Item_Weapon_HK416_C"
      onSelectWeapon={onSelectWeapon}
      comparisonSelection={null}
      onToggleComparison={vi.fn()}
      onClearComparison={vi.fn()}
    />
  );
  return onSelectWeapon;
}

describe("Phase 7 Dense Statistics UI", () => {
  it("keeps analysis provenance behind one user-facing disclosure", () => {
    renderDense();

    expect(screen.getByRole("heading", { name: "상세 통계" })).toBeDefined();
    const disclosure = screen.getByText("분석 기준").closest("details");
    expect(disclosure).not.toBeNull();
    expect((disclosure as HTMLDetailsElement).open).toBe(false);
    const context = screen.getByRole("region", { name: "분석 기준 상세" });
    expect(context.textContent).toContain("3경기");
    expect(context.textContent).toContain("제외된 경기");
    expect(context.textContent).toContain("2026-09-01");
    expect(context.textContent).toContain("2026-09-04");
    expect(context.textContent).toContain("2026-09-13");
    expect(context.textContent).not.toMatch(/parser|metric/i);
  });

  it("renders an accessible recent-placement chart and equivalent tabular source values", () => {
    renderDense();

    expect(screen.getByRole("img", { name: "최근 경기 배치 추이" })).toBeDefined();
    const table = screen.getByRole("table", { name: "최근 경기 배치 데이터" });
    expect(within(table).getByText("2026-09-01")).toBeDefined();
    expect(within(table).getByText("9위")).toBeDefined();
    expect(within(table).getByText("2026-09-04")).toBeDefined();
    expect(within(table).getByText("2위")).toBeDefined();
    expect(within(table).getAllByText("—").length).toBeGreaterThan(0);
    expect(table.textContent).not.toMatch(/match-(older|newer|null)/);
  });

  it("renders an observed recent-match placement distribution separately from the trend", () => {
    renderDense();

    const distribution = screen.getByRole("img", { name: "최근 경기 배치 분포" });
    expect(within(distribution).getByText("2위")).toBeDefined();
    expect(within(distribution).getByText("9위")).toBeDefined();
    expect(distribution.textContent).toContain("1경기");
    expect(distribution.textContent).not.toContain("—");
  });

  it("renders user-facing weapon columns and null markers without internal identifiers", () => {
    renderDense();

    const table = screen.getByRole("table", { name: "무기 상세 통계" });
    for (const label of [
      "무기",
      "사용 경기",
      "유효 경기",
      "사용률",
      "킬",
      "대미지",
      "평균 배치",
      "Top 10",
    ]) {
      expect(within(table).getByRole("columnheader", { name: label })).toBeDefined();
    }
    expect(within(table).getByText("M416")).toBeDefined();
    expect(within(table).getByText("알 수 없는 무기")).toBeDefined();
    expect(table.textContent).not.toMatch(/Item_Weapon_UnknownLaser_C|UNKNOWN|parser|metric/i);
    expect(within(table).getAllByText("—").length).toBeGreaterThanOrEqual(3);
  });

  it("renders only the selected weapon attachment context with user-facing unknown states", () => {
    const onSelectWeapon = renderDense();

    const table = screen.getByRole("table", { name: "M416 파츠 상세 통계" });
    expect(within(table).getByText("Vertical Foregrip")).toBeDefined();
    expect(within(table).getByText("알 수 없는 파츠")).toBeDefined();
    expect(table.textContent).not.toMatch(/Item_Attach_Weapon_ProtoScope_99_C|UNKNOWN|parser|metric/i);
    expect(within(table).getAllByText("—").length).toBeGreaterThanOrEqual(3);

    fireEvent.click(screen.getByRole("button", { name: /M416 파츠 보기/ }));
    expect(onSelectWeapon).toHaveBeenCalledTimes(1);
    expect(onSelectWeapon).toHaveBeenCalledWith("Item_Weapon_HK416_C");
  });

  it("renders a compact weapon comparison matrix without winner/score/rank semantics", () => {
    const onToggleComparison = vi.fn();
    render(
      <DenseStatisticsView
        player={player}
        matches={matches}
        weapons={weapons}
        attachments={attachments}
        selectedWeaponId="Item_Weapon_HK416_C"
        onSelectWeapon={vi.fn()}
        comparisonSelection={{
          kind: "weapon",
          platform: "steam",
          playerName: "DensePlayer",
          itemIds: ["Item_Weapon_HK416_C", "Item_Weapon_UnknownLaser_C"],
        }}
        onToggleComparison={onToggleComparison}
        onClearComparison={vi.fn()}
      />
    );

    const matrix = screen.getByRole("table", { name: "무기 비교" });
    for (const metric of ["사용 경기 / 유효 경기", "사용률", "킬", "대미지", "평균 배치", "Top 10"]) {
      expect(within(matrix).getByText(metric)).toBeDefined();
    }
    expect(within(matrix).getByText("M416")).toBeDefined();
    expect(matrix.textContent).toContain("정보 없음");
    expect(matrix.textContent).not.toContain("Item_Weapon_UnknownLaser_C");
    expect(within(matrix).getAllByText("—").length).toBeGreaterThanOrEqual(3);
    expect(matrix.textContent).not.toMatch(/winner|score|rank|추천|우승/i);

    fireEvent.click(screen.getByRole("button", { name: "M416 비교에서 제거" }));
    expect(onToggleComparison).toHaveBeenCalledWith("Item_Weapon_HK416_C");
  });

  it("keeps the accepted primary page and exposes exactly one 상세 통계 entry through the shared player nav", () => {
    const pagePath = path.resolve(
      __dirname,
      "../../src/app/[locale]/players/[platform]/[playerName]/page.tsx"
    );
    const shellPath = path.resolve(
      __dirname,
      "../../src/ui/navigation/AppShell.tsx"
    );
    const source = fs.readFileSync(pagePath, "utf-8");
    const shellSource = fs.readFileSync(shellPath, "utf-8");

    expect(source).toContain("<AppShell");
    expect(source).toContain("<PlayerVerticalSlice");
    expect(source).not.toContain("denseLink");
    expect(shellSource.match(/label: "상세 통계"/g)?.length ?? 0).toBe(1);
    expect(shellSource).toContain('suffix: "/statistics"');
  });
});
