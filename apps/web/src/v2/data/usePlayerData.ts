"use client";

import { useEffect, useMemo, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  addFavorite,
  favoritesQueryOptions,
  preferencesQueryOptions,
  recordHistory,
  removeFavorite,
  updatePreferences,
} from "@/api/account";
import { useAuthSession } from "@/api/authQuery";
import {
  attachmentAnalyticsQueryOptions,
  lifetimeSummaryQueryOptions,
  matchCombatQueryOptions,
  playerCombatQueryOptions,
  playerMasteryQueryOptions,
  playerQueryOptions,
  rankedSummaryQueryOptions,
  recentMatchesQueryOptions,
  seasonSummaryQueryOptions,
  weaponAnalyticsQueryOptions,
} from "@/api/product";
import { accountQueryKeys } from "@/api/queryKeys";
import { buildLoadout } from "@/v2/model/player";

/** All product + account data for one player page, from the generated OpenAPI boundary. */
export function usePlayerData(platform: string, playerName: string, requestedWeaponId: string | null) {
  const enabled = Boolean(playerName);
  // The detail view's data is loaded with the first-load screen (and its human check, if one is needed),
  // so opening 세부 통계 later shows it at once.
  const combat = useQuery({ ...playerCombatQueryOptions(platform, playerName), enabled });
  const mastery = useQuery({ ...playerMasteryQueryOptions(platform, playerName), enabled });
  const player = useQuery({ ...playerQueryOptions(platform, playerName), enabled });
  const matches = useQuery({ ...recentMatchesQueryOptions(platform, playerName), enabled });
  const weapons = useQuery({ ...weaponAnalyticsQueryOptions(platform, playerName), enabled });
  const season = useQuery({ ...seasonSummaryQueryOptions(platform, playerName, "current"), enabled });
  const ranked = useQuery({ ...rankedSummaryQueryOptions(platform, playerName, "current"), enabled });
  const lifetime = useQuery({ ...lifetimeSummaryQueryOptions(platform, playerName), enabled });

  // the detail view opens on the newest match's combat analysis (same query the page uses for its selection)
  const firstMatchId = matches.data?.matches?.[0]?.match_id ?? null;
  const firstMatchCombat = useQuery({
    ...matchCombatQueryOptions(platform, firstMatchId ?? "", player.data?.account_id ?? null),
    enabled: Boolean(firstMatchId && player.data?.account_id),
  });
  // settled (answered or failed) once the matches are known; a failure here never blocks the page
  const detailSettled =
    (combat.isFetched || combat.isError) &&
    (mastery.isFetched || mastery.isError) &&
    Boolean(matches.data) &&
    (!firstMatchId || !player.data?.account_id || firstMatchCombat.isFetched || firstMatchCombat.isError);

  const leadWeaponId = useMemo(() => buildLoadout(weapons.data).combat[0]?.identity.id ?? null, [weapons.data]);
  const knownIds = new Set((weapons.data?.weapons ?? []).map((w) => w.weapon_item_id));
  // The default weapon is pinned once chosen (while it stays in the list): a weapons poll that
  // reorders the lead gun must not switch the parts query and send "파츠 분석" back to loading.
  const pinned = useRef<string | null>(null);
  if (pinned.current && !knownIds.has(pinned.current)) pinned.current = null;
  if (!pinned.current && leadWeaponId) pinned.current = leadWeaponId;
  const defaultWeaponId = pinned.current;
  const weaponId = requestedWeaponId && knownIds.has(requestedWeaponId) ? requestedWeaponId : defaultWeaponId;
  // parts are unknown until the weapon list itself has answered
  const weaponsSettled = Boolean(weapons.data) || weapons.isError;
  const attachments = useQuery({
    ...attachmentAnalyticsQueryOptions(platform, playerName, weaponId ?? ""),
    enabled: Boolean(weaponId),
  });

  return {
    player,
    matches,
    weapons,
    season,
    ranked,
    lifetime,
    weaponId,
    detailSettled,
    attachments,
    /** Selected weapon's parts for the load gate. */
    attachmentsStatus: (!weaponsSettled ? "loading" : !weaponId ? "none" : attachments.data ? "loaded" : attachments.isError ? "failed" : "loading") as
      | "none"
      | "failed"
      | "loaded"
      | "loading",
    combat: combat.isError ? null : combat.data,
    mastery: mastery.isError ? null : mastery.data,
    attachmentsFor: (id: string) =>
      id !== weaponId ? undefined : attachments.isError ? null : attachments.data ?? undefined,
  };
}

/** Favorite / default-player / search-history utilities (best effort; never blocks analytics). */
export function usePlayerAccount(platform: string, playerName: string, accountId: string | undefined) {
  const queryClient = useQueryClient();
  const session = useAuthSession();
  const isAuthenticated = Boolean(session.data?.session);
  const favorites = useQuery(favoritesQueryOptions({ enabled: isAuthenticated }));
  const preferences = useQuery(preferencesQueryOptions({ enabled: isAuthenticated }));

  useEffect(() => {
    if (isAuthenticated && accountId) recordHistory(platform, accountId).catch(() => undefined);
  }, [isAuthenticated, accountId, platform]);

  const same = (p?: { platform: string; account_id: string; player_name?: string | null } | null) =>
    Boolean(p && p.platform === platform && (p.account_id === accountId || p.player_name?.toLowerCase() === playerName.toLowerCase()));
  const isFavorite = Boolean(favorites.data?.items?.some(same));
  const isDefault = same(preferences.data?.default_player);

  const toggleFavorite = useMutation({
    mutationFn: async () => {
      if (!accountId) return;
      if (isFavorite) await removeFavorite(platform, accountId);
      else await addFavorite(platform, accountId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountQueryKeys.favorites() }),
  });

  return { isAuthenticated, isFavorite, isDefault, toggleFavorite };
}
