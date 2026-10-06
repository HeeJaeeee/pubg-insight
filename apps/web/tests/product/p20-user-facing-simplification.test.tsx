/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "../helpers/render";
import { afterEach, describe, expect, it } from "vitest";

import { MetricProvenanceStrip } from "@/ui/compositions/MetricProvenanceStrip";
import { PlayerSeasonSummary } from "@/ui/product/PlayerSeasonSummary";
import { RecentMatchRail } from "@/ui/product/RecentMatchRail";

const WEB_ROOT = join(__dirname, "..", "..");

afterEach(() => cleanup());

describe("P20 user-facing simplification contract", () => {
  it("never exposes raw season ids and uses visible direct mode switching for meaningful modes", () => {
    render(
      <PlayerSeasonSummary
        season={{
          platform: "steam",
          account_id: "account.p20",
          player_name: "Player",
          season_id: "division.bro.official.pc-2018-43",
          game_modes: [
            { game_mode: "solo", rounds_played: 0, wins: 0, kills: 0, damage_dealt: 0 },
            { game_mode: "duo", rounds_played: 2, wins: 0, top10s: 1, kills: 3, damage_dealt: 280 },
            { game_mode: "squad", rounds_played: 4, wins: 1, top10s: 2, kills: 5, damage_dealt: 699.2 },
          ],
        }}
        ranked={undefined}
        lifetime={undefined}
        isLoading={false}
      />
    );

    const season = screen.getByRole("region", { name: "현재 시즌 요약" });
    expect(document.body.textContent).not.toContain("division.bro.official");
    expect(document.body.textContent).not.toContain("다른 모드");
    expect(document.body.textContent).not.toContain(" · ");

    const tabs = within(season).getByRole("tablist", { name: "현재 시즌 모드 선택" });
    const squad = within(tabs).getByRole("tab", { name: "스쿼드 3인칭" });
    const duo = within(tabs).getByRole("tab", { name: "듀오 3인칭" });
    expect(within(tabs).queryByRole("tab", { name: "솔로 3인칭" })).toBeNull();
    expect(squad.getAttribute("aria-selected")).toBe("true");

    fireEvent.click(duo);
    expect(duo.getAttribute("aria-selected")).toBe("true");
    expect(season.textContent).toContain("2경기");
    expect(season.textContent).toContain("3킬");
  });

  it("keeps recent matches free of English state names, decorative labels, and raw match ids", () => {
    render(
      <RecentMatchRail
        matches={[
          {
            match_id: "match-0123456789abcdef",
            state: "ready",
            ended_at: "2026-09-24T10:30:00Z",
            placement: 2,
          },
          {
            match_id: "match-fedcba9876543210",
            state: "partial",
            ended_at: "2026-09-24T09:30:00Z",
            placement: 8,
          },
        ]}
      />
    );

    const text = document.body.textContent ?? "";
    expect(text).not.toContain("RECENT FORM");
    expect(text).not.toContain("ready");
    expect(text).not.toContain("partial");
    expect(text).not.toContain("match-");
  });

  it("puts provenance behind one user-facing disclosure and hides parser/metric/cache jargon", () => {
    render(
      <MetricProvenanceStrip
        sampleSize={32}
        validMatchCount={29}
        partialMatchCount={3}
        windowLabel="최근 32경기"
        updatedLabel="2026-09-24 12:00"
        parserVersion="1.0.0"
        metricDefinitionVersion="1.0.0"
      />
    );

    const disclosure = screen.getByText("분석 기준").closest("details");
    expect(disclosure).not.toBeNull();
    expect((disclosure as HTMLDetailsElement).open).toBe(false);

    const text = disclosure?.textContent ?? "";
    expect(text).not.toMatch(/parser|metric|telemetry|stale|partial|cache|캐시/i);
    expect(text).not.toContain(" · ");
  });

  it("contains no known developer-facing display literals in normal product surfaces", () => {
    const files = [
      "src/app/[locale]/page.tsx",
      "src/app/[locale]/players/[platform]/[playerName]/statistics/page.tsx",
      "src/ui/product/PlayerVerticalSlice.tsx",
      "src/ui/product/RecentMatchRail.tsx",
      "src/ui/product/PlayerSeasonSummary.tsx",
      "src/ui/compositions/AttachmentRail.tsx",
      "src/ui/compositions/MetricProvenanceStrip.tsx",
      "src/ui/compositions/StateNotice.tsx",
      "src/ui/compositions/WeaponAnalyticsScene.tsx",
      "src/ui/statistics/AnalysisContextStrip.tsx",
      "src/ui/statistics/ComparisonMatrix.tsx",
      "src/ui/statistics/DenseAttachmentTable.tsx",
      "src/ui/statistics/DenseStatisticsView.tsx",
      "src/ui/statistics/DenseWeaponTable.tsx",
      "src/ui/statistics/RecentPlacementChart.tsx",
      "src/ui/statistics/SavedComparisonActions.tsx",
    ];
    const source = files
      .map((path) => readFileSync(join(WEB_ROOT, path), "utf8"))
      .join("\n");

    for (const literal of [
      "RECENT FORM",
      "캐시된 이전 분석 데이터(stale)",
      "처리 진행 중(partial)",
      "telemetry 누락",
      "무기/파츠 telemetry",
      "(UNKNOWN)",
      "공식 렌더 미제공",
      "Saved comparison",
      "표·비교",
      " · ",
      "parser {",
      "metric {",
    ]) {
      expect(source, literal).not.toContain(literal);
    }
  });
});
