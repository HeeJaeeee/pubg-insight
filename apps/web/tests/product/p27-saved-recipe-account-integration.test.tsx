/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen, within } from "../helpers/render";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";

import type { SavedComparison } from "@/api/comparison";
import {
  filterSavedComparisonsForPlayer,
} from "@/api/comparison";
import { SavedComparisonLibrary } from "@/ui/account/SavedComparisonLibrary";

afterEach(cleanup);

const saved: SavedComparison[] = [
  {
    comparison_id: "cmp-weapon",
    title: "M416 vs AWM",
    comparison_kind: "weapon",
    platform: "steam",
    account_id: "account.owner",
    player_name: "SavedTarget",
    parent_weapon_item_id: null,
    item_ids: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
    created_at: "2026-09-26T10:00:00Z",
    updated_at: "2026-09-26T10:00:00Z",
  },
  {
    comparison_id: "cmp-other",
    title: "Other player's comparison",
    comparison_kind: "weapon",
    platform: "steam",
    account_id: "account.other",
    player_name: "OtherTarget",
    parent_weapon_item_id: null,
    item_ids: ["Item_Weapon_AK47_C", "Item_Weapon_AUG_C"],
    created_at: "2026-09-26T11:00:00Z",
    updated_at: "2026-09-26T11:00:00Z",
  },
];

describe("P27 saved recipe Account/Statistics integration", () => {
  it("filters Statistics saved recipes to the current player context", () => {
    expect(
      filterSavedComparisonsForPlayer(saved, "steam", "account.owner").map(
        (item) => item.comparison_id,
      ),
    ).toEqual(["cmp-weapon"]);
  });

  it("renders the owner library in Account with a plain Statistics link and delete action", () => {
    const onDelete = vi.fn();

    render(
      <SavedComparisonLibrary
        comparisons={{ items: saved }}
        isLoading={false}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByRole("heading", { name: "저장된 비교" })).toBeDefined();
    expect(screen.getByText("M416 vs AWM")).toBeDefined();
    expect(screen.getByText("SavedTarget")).toBeDefined();

    const statsLink = screen.getByRole("link", {
      name: "M416 vs AWM 상세 통계 보기",
    });
    expect(within(statsLink).getByText("무기 2개")).toBeDefined();
    expect(statsLink.getAttribute("href")).toBe(
      "/players/steam/SavedTarget/statistics",
    );
    expect(statsLink.getAttribute("href")).not.toMatch(
      /comparison|restore|selected/i,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "M416 vs AWM 저장 비교 삭제" }),
    );
    expect(onDelete).toHaveBeenCalledWith("cmp-weapon");
  });

  it("renders an explicit empty state without inventing comparison data", () => {
    render(
      <SavedComparisonLibrary
        comparisons={{ items: [] }}
        isLoading={false}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("저장된 비교가 없습니다.")).toBeDefined();
  });
});
