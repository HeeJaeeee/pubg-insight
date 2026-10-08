/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import type { MatchDetail } from "@/api/product";
import { MatchDetailView } from "@/ui/product/MatchDetailView";

afterEach(() => cleanup());

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

function match(): MatchDetail {
  return {
    platform: "steam",
    match_id: "match-secret-p25",
    state: "ready",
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
    ],
    provenance: null,
  };
}

describe("P25 used-weapon continuity", () => {
  it("renders evidenced used weapons as human-facing links into Player analysis", () => {
    render(
      <MatchDetailView
        match={match()}
        playerName="WiskyNINJA"
        weaponAnalysisHref={(weaponId) =>
          "/players/steam/WiskyNINJA?weapon=" +
          encodeURIComponent(weaponId) +
          "&fromMatch=" +
          encodeURIComponent("match-secret-p25") +
          "#weapons"
        }
      />,
    );

    const m416 = screen.getByRole("link", { name: /M416 분석 보기/ });
    const awm = screen.getByRole("link", { name: /AWM 분석 보기/ });

    expect(m416.getAttribute("href")).toContain("weapon=Item_Weapon_HK416_C");
    expect(m416.getAttribute("href")).toContain("fromMatch=match-secret-p25");
    expect(awm.getAttribute("href")).toContain("weapon=Item_Weapon_AWM_C");
    expect(document.body.textContent).not.toContain("Item_Weapon_HK416_C");
    expect(document.body.textContent).not.toContain("match-secret-p25");
  });


});
