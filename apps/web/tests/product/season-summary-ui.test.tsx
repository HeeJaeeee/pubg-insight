/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, within } from "../helpers/render";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import type {
  LifetimeSummary,
  RankedSummary,
  SeasonSummary,
} from "@/api/product";
import { PlayerSeasonSummary } from "@/ui/product";

const season: SeasonSummary = {
  platform: "steam",
  account_id: "account.0000000000000001",
  player_name: "WiskyNINJA",
  season_id: "division.bro.official.pc-2018-01",
  game_modes: [
    {
      game_mode: "squad-fpp",
      rounds_played: 100,
      wins: 8,
      losses: 42,
      top10s: 25,
      kills: 90,
      assists: 3,
      damage_dealt: 12500.4,
      headshot_kills: 25,
      longest_kill: 88.2,
      revives: 15,
      time_survived: 90000.1,
      walk_distance: 15000.7,
      ride_distance: 4000.2,
      swim_distance: 120.5,
    },
  ],
};

const ranked: RankedSummary = {
  platform: "steam",
  account_id: "account.0000000000000001",
  player_name: "WiskyNINJA",
  season_id: "division.bro.official.pc-2018-01",
  game_modes: [
    {
      game_mode: "squad",
      matches_played: 50,
      rounds_played: 50,
      wins: 10,
      top10s: 20,
      kills: 120,
      deaths: 35,
      assists: 20,
      current_rank_point: 2900.1,
      best_rank_point: 3025.5,
      rank: "Platinum",
      rank_tier: "Platinum-3",
      tier: "Platinum",
    },
  ],
};

const lifetime: LifetimeSummary = {
  ...season,
  season_id: "lifetime",
};

afterEach(() => cleanup());

describe("Phase 11 Season/Ranked/Lifetime UI", () => {
  it("renders normalized current season, ranked, and lifetime summaries without exposing raw JSON", () => {
    render(
      <PlayerSeasonSummary
        season={season}
        ranked={ranked}
        lifetime={lifetime}
        isLoading={false}
      />
    );

    expect(
      screen.getByRole("heading", { name: "전적 요약" })
    ).toBeDefined();

    const current = screen.getByRole("region", { name: "현재 시즌 요약" });
    expect(within(current).getByText("스쿼드 1인칭")).toBeDefined();
    expect(current.textContent).toContain("100경기");
    expect(current.textContent).toContain("8승");
    expect(current.textContent).toContain("90킬");

    const rank = screen.getByRole("region", { name: "랭크 요약" });
    expect(within(rank).getByText("Platinum-3")).toBeDefined();
    expect(rank.textContent).toContain("50경기");
    expect(rank.textContent).toContain("10승");
    expect(rank.textContent).toContain("120킬");

    const total = screen.getByRole("region", { name: "누적 요약" });
    expect(within(total).getByText("스쿼드 1인칭")).toBeDefined();
    expect(total.textContent).toContain("평균 대미지");
    expect(total.textContent).toContain("125");

    expect(document.body.textContent).not.toContain("division.bro.official");
    expect(document.body.textContent).not.toContain("gameModeStats");
    expect(document.body.textContent).not.toContain("rankedGameModeStats");
  });

  it("keeps partial summary failure isolated from the primary player experience", () => {
    render(
      <PlayerSeasonSummary
        season={season}
        ranked={undefined}
        lifetime={lifetime}
        isLoading={false}
        rankedError="현재 랭크 통계를 불러올 수 없습니다."
      />
    );

    expect(screen.getByRole("region", { name: "현재 시즌 요약" })).toBeDefined();
    expect(screen.getByRole("region", { name: "누적 요약" })).toBeDefined();
    expect(screen.getByRole("status").textContent).toContain(
      "현재 랭크 통계를 불러올 수 없습니다."
    );
  });
});
