/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen } from "../helpers/render";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComparisonSelection } from "@/api/statistics";
import { SavedComparisonActions } from "@/ui/statistics/SavedComparisonActions";

const selection: ComparisonSelection = {
  kind: "weapon",
  platform: "steam",
  playerName: "DensePlayer",
  itemIds: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
};

const saved = [
  {
    comparison_id: "cmp-1",
    title: "M416 vs AWM",
    comparison_kind: "weapon" as const,
    platform: "steam",
    account_id: "account.phase7",
    player_name: "DensePlayer",
    parent_weapon_item_id: null,
    item_ids: ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
    created_at: "2026-09-13T10:00:00+00:00",
    updated_at: "2026-09-13T10:00:00+00:00",
  },
];

afterEach(() => cleanup());

describe("Phase 7 saved comparison actions", () => {
  it("keeps public comparison available signed out and communicates auth requirement for saving", () => {
    render(
      <SavedComparisonActions
        isAuthenticated={false}
        selection={selection}
        accountId="account.phase7"
        savedComparisons={[]}
        onSave={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onApply={vi.fn()}
      />
    );

    expect(screen.getByText(/비교는 로그인 없이 사용할 수 있습니다/)).toBeDefined();
    expect(screen.getByText(/저장하려면 로그인/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "비교 저장" })).toBeNull();
  });

  it("saves a valid two-operand recipe when authenticated", () => {
    const onSave = vi.fn();
    render(
      <SavedComparisonActions
        isAuthenticated
        selection={selection}
        accountId="account.phase7"
        savedComparisons={[]}
        onSave={onSave}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onApply={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText("비교 이름"), {
      target: { value: "My comparison" },
    });
    fireEvent.click(screen.getByRole("button", { name: "비교 저장" }));

    expect(onSave).toHaveBeenCalledWith("My comparison");
  });

  it("lists saved recipes and keeps rename/delete as explicit owner actions", () => {
    const onRename = vi.fn();
    const onDelete = vi.fn();
    render(
      <SavedComparisonActions
        isAuthenticated
        selection={selection}
        accountId="account.phase7"
        savedComparisons={saved}
        onSave={vi.fn()}
        onRename={onRename}
        onDelete={onDelete}
        onApply={vi.fn()}
      />
    );

    expect(screen.getByText("M416 vs AWM")).toBeDefined();
    fireEvent.change(screen.getByLabelText("M416 vs AWM 새 이름"), {
      target: { value: "Range comparison" },
    });
    fireEvent.click(screen.getByRole("button", { name: "M416 vs AWM 이름 변경" }));
    expect(onRename).toHaveBeenCalledWith("cmp-1", "Range comparison");

    fireEvent.click(screen.getByRole("button", { name: "M416 vs AWM 삭제" }));
    expect(onDelete).toHaveBeenCalledWith("cmp-1");
  });

  it("applies a saved recipe back into the live comparison through an explicit action", () => {
    const onApply = vi.fn();
    render(
      <SavedComparisonActions
        isAuthenticated
        selection={null}
        accountId="account.phase7"
        savedComparisons={saved}
        onSave={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onApply={onApply}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "M416 vs AWM 불러오기" }));
    expect(onApply).toHaveBeenCalledWith("cmp-1");
  });

  it("shows persistence failure without replacing the public comparison", () => {
    render(
      <SavedComparisonActions
        isAuthenticated
        selection={selection}
        accountId="account.phase7"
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
