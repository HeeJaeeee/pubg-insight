/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "../helpers/render";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FavoritePlayers } from "../../src/ui/account/FavoritePlayers";
import { PersistedPlayerSettings } from "../../src/ui/account/PersistedPlayerSettings";
import { RecentPlayerHistory } from "../../src/ui/account/RecentPlayerHistory";
import { FavoritePlayerAction } from "../../src/ui/product/FavoritePlayerAction";

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderWithClient(ui: React.ReactElement, client = createTestQueryClient()) {
  return {
    ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>),
    client,
  };
}

describe("Account Persistence UI Components (RED Contract)", () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("PersistedPlayerSettings", () => {
    it("renders theme selector and default player info when populated", () => {
      renderWithClient(
        <PersistedPlayerSettings
          preferences={{
            theme_mode: "dark",
            default_player: {
              platform: "steam",
              account_id: "account.123",
              player_name: "Shroud",
            },
          }}
          isLoading={false}
          onThemeChange={vi.fn()}
          onClearDefaultPlayer={vi.fn()}
        />
      );

      expect(screen.getByText("테마")).toBeDefined();
      expect(screen.getByText("Shroud")).toBeDefined();
      expect(screen.getByText(/steam/i)).toBeDefined();
      expect(screen.getByRole("button", { name: "기본 플레이어 해제" })).toBeDefined();
    });

    it("renders empty default player notice when none set", () => {
      renderWithClient(
        <PersistedPlayerSettings
          preferences={{
            theme_mode: "system",
            default_player: null,
          }}
          isLoading={false}
          onThemeChange={vi.fn()}
          onClearDefaultPlayer={vi.fn()}
        />
      );

      expect(screen.getByText("기본 플레이어가 설정되지 않았습니다.")).toBeDefined();
    });

    it("triggers onThemeChange when theme option is changed", () => {
      const onThemeChange = vi.fn();
      renderWithClient(
        <PersistedPlayerSettings
          preferences={{
            theme_mode: "system",
            default_player: null,
          }}
          isLoading={false}
          onThemeChange={onThemeChange}
          onClearDefaultPlayer={vi.fn()}
        />
      );

      const darkOption =
        screen.queryByRole("radio", { name: "다크" }) ||
        screen.getByRole("button", { name: "다크" });
      fireEvent.click(darkOption);
      expect(onThemeChange).toHaveBeenCalledWith("dark");
    });
  });

  describe("FavoritePlayers", () => {
    it("renders empty state when user has no favorites", () => {
      renderWithClient(
        <FavoritePlayers
          favorites={{ items: [] }}
          isLoading={false}
          onRemoveFavorite={vi.fn()}
        />
      );

      expect(screen.getByText("즐겨찾는 플레이어가 없습니다.")).toBeDefined();
    });

    it("renders list of favorites with remove action when populated", () => {
      const onRemove = vi.fn();
      renderWithClient(
        <FavoritePlayers
          favorites={{
            items: [
              {
                platform: "steam",
                account_id: "acc.1",
                player_name: "Inonix",
                created_at: "2026-09-13T00:00:00Z",
              },
              {
                platform: "kakao",
                account_id: "acc.2",
                player_name: "Loki",
                created_at: "2026-09-13T01:00:00Z",
              },
            ],
          }}
          isLoading={false}
          onRemoveFavorite={onRemove}
        />
      );

      expect(screen.getByText("Inonix")).toBeDefined();
      expect(screen.getByText("Loki")).toBeDefined();
      const removeButtons = screen.getAllByRole("button", { name: "즐겨찾기 해제" });
      expect(removeButtons).toHaveLength(2);

      fireEvent.click(removeButtons[0]);
      expect(onRemove).toHaveBeenCalledWith("steam", "acc.1");
    });
  });

  describe("RecentPlayerHistory", () => {
    it("renders empty state when search history is empty", () => {
      renderWithClient(
        <RecentPlayerHistory
          history={{ items: [] }}
          isLoading={false}
          onClearHistory={vi.fn()}
        />
      );

      expect(screen.getByText("최근 검색 기록이 없습니다.")).toBeDefined();
    });

    it("renders history items and allows clear-all", () => {
      const onClear = vi.fn();
      renderWithClient(
        <RecentPlayerHistory
          history={{
            items: [
              {
                platform: "steam",
                account_id: "acc.1",
                player_name: "Pio",
                last_searched_at: "2026-09-13T02:00:00Z",
                search_count: 5,
              },
            ],
          }}
          isLoading={false}
          onClearHistory={onClear}
        />
      );

      expect(screen.getByText("Pio")).toBeDefined();
      expect(screen.getByText("5회 검색")).toBeDefined();

      const clearButton = screen.getByRole("button", { name: "기록 삭제" });
      fireEvent.click(clearButton);
      expect(onClear).toHaveBeenCalled();
    });
  });

  describe("FavoritePlayerAction", () => {
    it("renders sign-in affordance when user is signed out", () => {
      renderWithClient(
        <FavoritePlayerAction
          platform="steam"
          accountId="acc.123"
          playerName="Danawa"
          isAuthenticated={false}
          isFavorite={false}
          isDefault={false}
          onToggleFavorite={vi.fn()}
          onToggleDefault={vi.fn()}
        />
      );

      expect(screen.getByText("로그인 후 즐겨찾기")).toBeDefined();
    });

    it("allows adding and removing favorite when authenticated", () => {
      const onToggleFav = vi.fn();
      const { rerender } = renderWithClient(
        <FavoritePlayerAction
          platform="steam"
          accountId="acc.123"
          playerName="Danawa"
          isAuthenticated={true}
          isFavorite={false}
          isDefault={false}
          onToggleFavorite={onToggleFav}
          onToggleDefault={vi.fn()}
        />
      );

      const favButton = screen.getByRole("button", { name: "즐겨찾기 추가" });
      fireEvent.click(favButton);
      expect(onToggleFav).toHaveBeenCalled();

      // Rerender as favorited
      rerender(
        <FavoritePlayerAction
          platform="steam"
          accountId="acc.123"
          playerName="Danawa"
          isAuthenticated={true}
          isFavorite={true}
          isDefault={false}
          onToggleFavorite={onToggleFav}
          onToggleDefault={vi.fn()}
        />
      );

      expect(screen.getByRole("button", { name: "즐겨찾기 해제" })).toBeDefined();
    });

    it("allows setting and clearing default player when authenticated", () => {
      const onToggleDef = vi.fn();
      const { rerender } = renderWithClient(
        <FavoritePlayerAction
          platform="steam"
          accountId="acc.123"
          playerName="Danawa"
          isAuthenticated={true}
          isFavorite={true}
          isDefault={false}
          onToggleFavorite={vi.fn()}
          onToggleDefault={onToggleDef}
        />
      );

      const defButton = screen.getByRole("button", { name: "기본 플레이어로 설정" });
      fireEvent.click(defButton);
      expect(onToggleDef).toHaveBeenCalled();

      // Rerender as default
      rerender(
        <FavoritePlayerAction
          platform="steam"
          accountId="acc.123"
          playerName="Danawa"
          isAuthenticated={true}
          isFavorite={true}
          isDefault={true}
          onToggleFavorite={vi.fn()}
          onToggleDefault={onToggleDef}
        />
      );

      expect(screen.getByRole("button", { name: "기본 플레이어 해제" })).toBeDefined();
    });
  });
});
