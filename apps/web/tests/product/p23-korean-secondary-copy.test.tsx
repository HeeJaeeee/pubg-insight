/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FavoritePlayers } from "@/ui/account/FavoritePlayers";
import { PersistedPlayerSettings } from "@/ui/account/PersistedPlayerSettings";
import { RecentPlayerHistory } from "@/ui/account/RecentPlayerHistory";

afterEach(() => cleanup());

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

describe("P23 Korean-first secondary copy", () => {
  it("removes the frozen bilingual/English account copy set from user-facing source", () => {
    const visibleSource = [
      source("src/ui/account/PersistedPlayerSettings.tsx"),
      source("src/ui/account/FavoritePlayers.tsx"),
      source("src/ui/account/RecentPlayerHistory.tsx"),
      source("src/ui/auth/AccountManagementView.tsx"),
    ].join("\n");

    for (const copy of [
      "Theme & Default Player",
      "Theme Preference",
      "Default Player",
      "Clear Default",
      "No default player set",
      "Favorite Players",
      "No favorite players saved yet",
      "Remove (삭제)",
      "Recent Search History",
      "No recent searches",
      "Clear History",
      " searches (",
      "2FA",
      "impersonation",
    ]) {
      expect(visibleSource).not.toContain(copy);
    }
  });

  it("renders account preferences with Korean-first labels and theme choices", () => {
    render(
      <PersistedPlayerSettings
        preferences={{ theme_mode: "system", default_player: null }}
        onThemeChange={vi.fn()}
        onClearDefaultPlayer={vi.fn()}
      />,
    );

    expect(screen.getByText("계정 설정")).not.toBeNull();
    expect(screen.getByText("테마")).not.toBeNull();
    expect(screen.getByRole("radio", { name: "시스템" })).not.toBeNull();
    expect(screen.getByRole("radio", { name: "라이트" })).not.toBeNull();
    expect(screen.getByRole("radio", { name: "다크" })).not.toBeNull();
    expect(screen.getByText("기본 플레이어가 설정되지 않았습니다.")).not.toBeNull();
  });

  it("renders favorite and recent-search empty/actions without duplicate English", () => {
    const { rerender } = render(
      <FavoritePlayers
        favorites={{ items: [] }}
        onRemoveFavorite={vi.fn()}
      />,
    );

    expect(screen.getByText("즐겨찾는 플레이어가 없습니다.")).not.toBeNull();

    rerender(
      <RecentPlayerHistory
        history={{
          items: [
            {
              platform: "steam",
              account_id: "account.p23",
              player_name: "Pio",
              last_searched_at: "2026-09-25T00:00:00Z",
              search_count: 5,
            },
          ],
        }}
        onClearHistory={vi.fn()}
      />,
    );

    expect(screen.getByText("5회 검색")).not.toBeNull();
    expect(screen.getByRole("button", { name: "기록 삭제" })).not.toBeNull();
  });
});
