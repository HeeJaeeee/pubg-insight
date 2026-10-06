/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { AppShell } from "@/ui/navigation/AppShell";
import { PlayerSeasonSummary } from "@/ui/product/PlayerSeasonSummary";
import { RecentMatchRail } from "@/ui/product/RecentMatchRail";

afterEach(() => cleanup());

describe("P16 information architecture shell", () => {
  it("exposes the primary player navigation without mixing account utilities into it", () => {
    render(
      <AppShell
        playerHref="/players/steam/TestPlayer"
        playerName="TestPlayer"
        activeSection="overview"
        search={<div aria-label="player search slot">search</div>}
        utility={<a href="/account">내 계정</a>}
      >
        <div>content</div>
      </AppShell>
    );

    const nav = screen.getByRole("navigation", { name: "플레이어 분석 메뉴" });
    expect(nav.textContent).toContain("개요");
    expect(nav.textContent).toContain("최근 경기");
    expect(nav.textContent).toContain("무기 인사이트");
    expect(nav.textContent).toContain("상세 통계");
    expect(nav.textContent).not.toContain("내 계정");
    expect(screen.getByRole("link", { name: "PUBG Insight" })).toBeDefined();
  });

  it("promotes familiar current ranked values before secondary analysis detail", () => {
    render(
      <PlayerSeasonSummary
        season={{
          platform: "steam",
          account_id: "account.p16",
          player_name: "TestPlayer",
          season_id: "season-current",
          game_modes: [{
            game_mode: "squad-fpp",
            rounds_played: 42,
            wins: 6,
            top10s: 18,
            kills: 91,
            damage_dealt: 13420,
          }],
        }}
        ranked={{
          platform: "steam",
          account_id: "account.p16",
          player_name: "TestPlayer",
          season_id: "season-current",
          game_modes: [{
            game_mode: "squad-fpp",
            matches_played: 28,
            wins: 4,
            top10s: 12,
            kills: 65,
            deaths: 24,
            current_rank_point: 2874,
            best_rank_point: 3012,
            rank_tier: "Platinum-2",
          }],
        }}
        lifetime={undefined}
        isLoading={false}
      />
    );

    expect(screen.getByText("Platinum-2")).toBeDefined();
    expect(screen.getByText(/2,874/)).toBeDefined();
    const current = screen.getByRole("region", { name: "현재 시즌 요약" });
    expect(current.textContent).toContain("42경기");
    expect(screen.getByText("2.71")).toBeDefined();
    expect(screen.getByText("14.3%")).toBeDefined();
    expect(current.textContent).toContain("평균 대미지");
    expect(current.textContent).toContain("319.5");
    expect(current.textContent).not.toContain("13,420");
  });

  it("shows match time context instead of making the opaque match id the primary label", () => {
    render(
      <RecentMatchRail
        matches={[{
          match_id: "2b478781-opaque-server-id",
          state: "ready",
          ended_at: "2026-09-22T10:20:00Z",
          placement: 2,
        }]}
      />
    );

    expect(screen.getByText("2위")).toBeDefined();
    expect(screen.getByText(/09\.22|9월 22일/)).toBeDefined();
    expect(document.body.textContent).not.toContain("2b478781");
  });
});
