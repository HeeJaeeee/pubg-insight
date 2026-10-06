/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, within } from "../helpers/render";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";

import type {
  AttachmentAnalyticsCollection,
  PlayerSummary,
  WeaponAnalyticsCollection,
} from "@/api/product";
import { PlayerVerticalSlice } from "@/ui/product/PlayerVerticalSlice";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
}));

afterEach(cleanup);

const provenance = {
  sample_size: 8,
  valid_match_count: 7,
  partial_match_count: 1,
  window_start: "2026-09-20T00:00:00Z",
  window_end: "2026-09-25T00:00:00Z",
  updated_at: "2026-09-25T08:00:00Z",
  parser_version: "1.0.0",
  metric_definition_version: "1.0.0",
};

const player: PlayerSummary = {
  platform: "steam",
  account_id: "account.p26",
  player_name: "P26Player",
  state: "ready",
  discovered_match_count: 8,
  ready_match_count: 8,
  partial_match_count: 0,
  updated_at: "2026-09-25T08:00:00Z",
};

const weapons: WeaponAnalyticsCollection = {
  platform: "steam",
  player_name: "P26Player",
  state: "ready",
  pending_match_count: 0,
  provenance,
  weapons: [
    {
      weapon_item_id: "Item_Weapon_HK416_C",
      valid_match_count: 7,
      usage_match_count: 5,
      usage_rate: 5 / 7,
      attack_count: 0,
      hit_count: 0,
      kills: 7,
      damage: 840,
      average_placement_when_used: 4.2,
      top10_rate_when_used: 0.6,
      provenance,
    },
  ],
};

function attachments(
  state: AttachmentAnalyticsCollection["state"],
  items: AttachmentAnalyticsCollection["attachments"] = [],
): AttachmentAnalyticsCollection {
  return {
    platform: "steam",
    player_name: "P26Player",
    weapon_item_id: "Item_Weapon_HK416_C",
    state,
    pending_match_count: 0,
    provenance,
    attachments: items,
  };
}

describe("P26 attachment primary states", () => {
  it("shows attachment loading without falsely claiming that no attachment evidence exists", () => {
    render(
      <PlayerVerticalSlice
        player={player}
        weapons={weapons}
        selectedWeaponId="Item_Weapon_HK416_C"
        attachmentsLoading
      />,
    );

    expect(screen.getByText("파츠 분석을 불러오는 중입니다.")).toBeDefined();
    expect(screen.queryByText("장착된 파츠 기록이 없습니다.")).toBeNull();
  });

  it("shows attachment-specific partial evidence even when the Player itself is ready", () => {
    render(
      <PlayerVerticalSlice
        player={player}
        weapons={weapons}
        attachments={attachments("partial")}
        selectedWeaponId="Item_Weapon_HK416_C"
      />,
    );

    expect(screen.getByText("일부 경기의 파츠 기록만 반영했습니다.")).toBeDefined();
    expect(screen.getByText("현재 확인 가능한 파츠 기록이 없습니다.")).toBeDefined();
  });

  it("renders null attachment outcome metrics as unavailable instead of fabricating values", () => {
    render(
      <PlayerVerticalSlice
        player={player}
        weapons={weapons}
        attachments={attachments("ready", [
          {
            weapon_item_id: "Item_Weapon_HK416_C",
            attachment_item_id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
            attachment_usage_match_count: 2,
            weapon_usage_match_count: 5,
            attachment_usage_rate: null,
            average_placement_when_used: null,
            top10_rate_when_used: null,
            provenance,
          },
        ])}
        selectedWeaponId="Item_Weapon_HK416_C"
        selectedAttachmentId="Item_Attach_Weapon_Muzzle_Compensator_Large_C"
      />,
    );

    const section = screen.getByTestId("selected-attachment-analytics");
    expect(within(section).getAllByText("-")).toHaveLength(3);
  });
});
