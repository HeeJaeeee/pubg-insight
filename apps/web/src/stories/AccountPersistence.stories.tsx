import type { Meta, StoryFn } from "@storybook/nextjs-vite";
import { useState } from "react";
import {
  FavoritePlayers,
  PersistedPlayerSettings,
  RecentPlayerHistory,
} from "@/ui/account";
import { FavoritePlayerAction } from "@/ui/product";
import type {
  AccountPreferences,
  FavoritePlayers as FavoritePlayersType,
  RecentPlayerSearches,
} from "@/api/account";

const meta: Meta = {
  title: "Phase 6/Account Persistence",
  parameters: {
    nextjs: {
      appDirectory: true,
    },
    docs: {
      description: {
        component:
          "Phase 6 Account Persistence Storybook states covering PersistedPlayerSettings, FavoritePlayers, RecentPlayerHistory, and FavoritePlayerAction.",
      },
    },
  },
};

export default meta;

export const PopulatedAccount: StoryFn = () => {
  const [preferences, setPreferences] = useState<AccountPreferences>({
    theme_mode: "dark",
    default_player: {
      platform: "steam",
      account_id: "acc.123",
      player_name: "WiskyNINJA",
    },
  });

  const [favorites, setFavorites] = useState<FavoritePlayersType>({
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
  });

  const [history, setHistory] = useState<RecentPlayerSearches>({
    items: [
      {
        platform: "steam",
        account_id: "acc.1",
        player_name: "Pio",
        last_searched_at: "2026-09-13T02:00:00Z",
        search_count: 5,
      },
      {
        platform: "steam",
        account_id: "acc.2",
        player_name: "seoul",
        last_searched_at: "2026-09-13T03:00:00Z",
        search_count: 3,
      },
    ],
  });

  return (
    <div style={{ maxWidth: "720px", width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: "var(--space-4, 16px)", padding: "var(--space-4, 16px)", boxSizing: "border-box" }}>
      <PersistedPlayerSettings
        preferences={preferences}
        onThemeChange={(theme) => setPreferences((p) => ({ ...p, theme_mode: theme }))}
        onClearDefaultPlayer={() => setPreferences((p) => ({ ...p, default_player: null }))}
      />
      <FavoritePlayers
        favorites={favorites}
        onRemoveFavorite={(platform, accountId) =>
          setFavorites((f) => ({
            items: (f?.items ?? []).filter(
              (i) => !(i.platform === platform && i.account_id === accountId)
            ),
          }))
        }
      />
      <RecentPlayerHistory
        history={history}
        onClearHistory={() => setHistory({ items: [] })}
      />
    </div>
  );
};

export const EmptyAccount: StoryFn = () => {
  return (
    <div style={{ maxWidth: "720px", width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: "var(--space-4, 16px)", padding: "var(--space-4, 16px)", boxSizing: "border-box" }}>
      <PersistedPlayerSettings
        preferences={{ theme_mode: "system", default_player: null }}
        onThemeChange={() => {}}
        onClearDefaultPlayer={() => {}}
      />
      <FavoritePlayers
        favorites={{ items: [] }}
        onRemoveFavorite={() => {}}
      />
      <RecentPlayerHistory
        history={{ items: [] }}
        onClearHistory={() => {}}
      />
    </div>
  );
};

export const PlayerActionStates: StoryFn = () => {
  const [isFav, setIsFav] = useState(false);
  const [isDef, setIsDef] = useState(false);

  return (
    <div style={{ maxWidth: "720px", width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: "var(--space-4, 16px)", padding: "var(--space-4, 16px)", boxSizing: "border-box" }}>
      <section style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <h3>Signed Out Affordance</h3>
        <FavoritePlayerAction
          platform="steam"
          accountId="acc.123"
          playerName="WiskyNINJA"
          isAuthenticated={false}
          isFavorite={false}
          isDefault={false}
          onToggleFavorite={() => {}}
          onToggleDefault={() => {}}
        />
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <h3>Signed In (Interactive)</h3>
        <FavoritePlayerAction
          platform="steam"
          accountId="acc.123"
          playerName="WiskyNINJA"
          isAuthenticated={true}
          isFavorite={isFav}
          isDefault={isDef}
          onToggleFavorite={() => setIsFav((v) => !v)}
          onToggleDefault={() => setIsDef((v) => !v)}
        />
      </section>
    </div>
  );
};
