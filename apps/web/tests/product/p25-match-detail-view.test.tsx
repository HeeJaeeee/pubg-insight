/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import type { MatchDetail } from "@/api/product";
import { MatchDetailView } from "@/ui/product/MatchDetailView";

afterEach(() => cleanup());

function match(state: MatchDetail["state"] = "ready"): MatchDetail {
  return {
    platform: "steam",
    match_id: "match-secret-p25",
    state,
    ended_at: "2026-09-25T05:30:00Z",
    participants: [
      {
        account_id: "account.target",
        player_name: "WiskyNINJA",
        placement: 2,
        weapons: [
          {
            weapon_item_id: "Item_Weapon_HK416_C",
            kills: 3,
            damage: 412.5,
          },
          {
            weapon_item_id: "Item_Weapon_AWM_C",
            kills: 1,
            damage: 187.25,
          },
        ],
      },
      {
        account_id: "account.other",
        player_name: "OtherPlayer",
        placement: 8,
        weapons: [],
      },
    ],
    provenance: null,
  };
}

describe("P25 player-centric Match Detail", () => {
  it("shows the searched player, match time, placement and confirmed weapon count without raw Match ID or unrelated participants", () => {
    render(<MatchDetailView match={match()} playerName="WiskyNINJA" />);

    expect(screen.getByRole("heading", { name: "WiskyNINJA" })).not.toBeNull();
    expect(screen.getByText("2위")).not.toBeNull();
    expect(screen.getByText("확인된 사용 무기 2개")).not.toBeNull();
    expect(screen.getByText(/9월 25일/)).not.toBeNull();
    expect(document.body.textContent).not.toContain("match-secret-p25");
    expect(document.body.textContent).not.toContain("OtherPlayer");
  });

  it.each([
    ["pending", "경기 기록을 확인하고 있습니다."],
    ["partial", "확인된 경기 기록만 표시합니다."],
    ["stale", "마지막으로 확인된 경기 기록을 표시합니다."],
  ] as const)("renders truthful %s serving state copy", (state, copy) => {
    render(<MatchDetailView match={match(state)} playerName="WiskyNINJA" />);

    expect(document.body.textContent).toContain(copy);
  });

  it("renders a human not-found state without exposing raw error codes", () => {
    render(
      <MatchDetailView
        playerName="WiskyNINJA"
        error={{ code: "MATCH_NOT_FOUND" }}
      />,
    );

    expect(screen.getByRole("alert").textContent).toContain("경기 기록을 찾을 수 없습니다.");
    expect(document.body.textContent).not.toContain("MATCH_NOT_FOUND");
  });

  it("treats a missing searched-player participant as incomplete evidence rather than inventing a result", () => {
    const data = match();
    data.participants = data.participants?.filter(
      (participant) => participant.player_name !== "WiskyNINJA",
    );

    render(<MatchDetailView match={data} playerName="WiskyNINJA" />);

    expect(document.body.textContent).toContain(
      "검색한 플레이어의 참가 기록을 확인하지 못했습니다.",
    );
    expect(document.body.textContent).not.toContain("0위");
  });
});
