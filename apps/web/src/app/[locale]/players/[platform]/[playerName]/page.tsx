"use client";
import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  playerQueryOptions,
  recentMatchesQueryOptions,
  weaponAnalyticsQueryOptions,
  attachmentAnalyticsQueryOptions,
  seasonSummaryQueryOptions,
  rankedSummaryQueryOptions,
  lifetimeSummaryQueryOptions,
} from "@/api/product";
import { useAuthSession } from "@/api/authQuery";
import {
  favoritesQueryOptions,
  preferencesQueryOptions,
  addFavorite,
  removeFavorite,
  updatePreferences,
  recordHistory,
} from "@/api/account";
import { accountQueryKeys } from "@/api/queryKeys";
import {
  FavoritePlayerAction,
  PlayerSearchForm,
  PlayerSeasonSummary,
  PlayerVerticalSlice,
} from "@/ui/product";
import { AppShell } from "@/ui/navigation";
import { buildAnalysisSelectionHref } from "@/app/[locale]/players/[platform]/[playerName]/analysis-context";
import styles from "@/app/[locale]/players/[platform]/[playerName]/player-page.module.css";

export default function PlayerResultPage() {
    const t = useTranslations();
  const params = useParams<{ platform: string; playerName: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const platform = params?.platform ?? "steam";
  const playerName = decodeURIComponent(params?.playerName ?? "");
  const playerHref = "/players/" + encodeURIComponent(platform) + "/" + encodeURIComponent(playerName);

  const queryClient = useQueryClient();
  const sessionQuery = useAuthSession();
  const isAuthenticated = Boolean(sessionQuery.data?.session);

  const playerQuery = useQuery(playerQueryOptions(platform, playerName));
  const matchesQuery = useQuery(recentMatchesQueryOptions(platform, playerName));
  const weaponsQuery = useQuery(weaponAnalyticsQueryOptions(platform, playerName));

  // The API contract accepts the "current" alias for both routes. Start these
  // independently so ranked/lifetime rendering is not serialized behind season resolution.
  const summariesEnabled = Boolean(playerName);
  const seasonQuery = useQuery({
    ...seasonSummaryQueryOptions(platform, playerName, "current"),
    enabled: summariesEnabled,
  });
  const rankedQuery = useQuery({
    ...rankedSummaryQueryOptions(platform, playerName, "current"),
    enabled: summariesEnabled,
  });
  const lifetimeQuery = useQuery({
    ...lifetimeSummaryQueryOptions(platform, playerName),
    enabled: summariesEnabled,
  });

  const requestedWeaponId = searchParams.get("weapon") ?? undefined;
  const requestedWeaponIsAvailable = Boolean(
    requestedWeaponId &&
      weaponsQuery.data?.weapons?.some(
        (weapon) => weapon.weapon_item_id === requestedWeaponId,
      ),
  );
  const activeWeaponId =
    (requestedWeaponIsAvailable ? requestedWeaponId : undefined) ??
    weaponsQuery.data?.weapons?.[0]?.weapon_item_id;

  const fromMatchId = searchParams.get("fromMatch");
  const analysisReturnHref = fromMatchId
    ? playerHref + "/matches/" + encodeURIComponent(fromMatchId)
    : undefined;

  const attachmentsQuery = useQuery({
    ...attachmentAnalyticsQueryOptions(platform, playerName, activeWeaponId ?? ""),
    enabled: Boolean(activeWeaponId),
  });
  const requestedAttachmentId = searchParams.get("attachment") ?? undefined;
  const requestedAttachmentIsAvailable = Boolean(
    requestedAttachmentId &&
      attachmentsQuery.data?.attachments?.some(
        (attachment) => attachment.attachment_item_id === requestedAttachmentId,
      ),
  );
  const activeAttachmentId = requestedAttachmentIsAvailable
    ? requestedAttachmentId
    : undefined;

  const accountId = playerQuery.data?.account_id;

  useEffect(() => {
    if (isAuthenticated && accountId) {
      recordHistory(platform, accountId).catch(() => {
        // Best-effort account utility; public analytics must stay independent.
      });
    }
  }, [isAuthenticated, accountId, platform]);

  const favoritesQuery = useQuery(favoritesQueryOptions({ enabled: isAuthenticated }));
  const preferencesQuery = useQuery(preferencesQueryOptions({ enabled: isAuthenticated }));

  const isFavorite = Boolean(
    favoritesQuery.data?.items?.some(
      (item) =>
        item.platform === platform &&
        (item.account_id === accountId ||
          item.player_name?.toLowerCase() === playerName.toLowerCase())
    )
  );

  const isDefault = Boolean(
    preferencesQuery.data?.default_player &&
      preferencesQuery.data.default_player.platform === platform &&
      (preferencesQuery.data.default_player.account_id === accountId ||
        preferencesQuery.data.default_player.player_name?.toLowerCase() ===
          playerName.toLowerCase())
  );

  const toggleFavoriteMutation = useMutation({
    mutationFn: async () => {
      if (!accountId) return;
      if (isFavorite) await removeFavorite(platform, accountId);
      else await addFavorite(platform, accountId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.favorites() });
    },
  });

  const toggleDefaultMutation = useMutation({
    mutationFn: async () => {
      if (!accountId) return;
      const themeMode = preferencesQuery.data?.theme_mode ?? "system";
      if (isDefault) {
        await updatePreferences({ theme_mode: themeMode, default_player: null });
      } else {
        await updatePreferences({
          theme_mode: themeMode,
          default_player: { platform, account_id: accountId },
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.preferences() });
    },
  });

  interface ErrorResponse {
    code?: string;
    message?: string;
    detail?: {
      code?: string;
      message?: string;
      retry_after?: number;
      [key: string]: unknown;
    };
    details?: {
      retry_after?: number;
      [key: string]: unknown;
    };
  }

  const queryErr = playerQuery.error as ErrorResponse | null;
  const error = queryErr
    ? {
        code: queryErr.detail?.code || queryErr.code || "PLAYER_NOT_FOUND",
        message:
          queryErr.detail?.message || queryErr.message || "플레이어를 찾을 수 없습니다.",
        details:
          queryErr.detail?.retry_after != null
            ? { retry_after: queryErr.detail.retry_after }
            : queryErr.details,
      }
    : null;

  const utility = (
    <Link className={styles.utilityLink} href={isAuthenticated ? "/account" : "/login"}>
      {isAuthenticated ? t('내 계정') : t('로그인')}
    </Link>
  );

  const overview = playerQuery.data ? (
    <PlayerSeasonSummary
      season={seasonQuery.data}
      ranked={rankedQuery.data}
      lifetime={lifetimeQuery.data}
      isLoading={seasonQuery.isLoading || rankedQuery.isLoading || lifetimeQuery.isLoading}
      seasonError={seasonQuery.error ? "현재 시즌 통계를 불러올 수 없습니다." : undefined}
      rankedError={rankedQuery.error ? "현재 랭크 통계를 불러올 수 없습니다." : undefined}
      lifetimeError={lifetimeQuery.error ? "누적 통계를 불러올 수 없습니다." : undefined}
    />
  ) : null;

  return (
    <AppShell
      playerHref={playerHref}
      playerName={playerQuery.data?.player_name ?? playerName}
      activeSection="overview"
      statisticsHref={playerHref + "/statistics"}
      statisticsLabel={t('상세 통계')}
      search={
        <PlayerSearchForm
          defaultPlatform={platform}
          defaultPlayerName={playerName}
          isLoading={playerQuery.isLoading}
        />
      }
      utility={utility}
    >
      <main id="main-content" tabIndex={-1} className={styles.main}>
        <PlayerVerticalSlice
          player={playerQuery.data}
          matches={matchesQuery.data?.matches}
          matchesLoading={matchesQuery.isLoading}
          showMatchRegion
          weapons={weaponsQuery.data}
          attachments={attachmentsQuery.data}
          attachmentsLoading={attachmentsQuery.isLoading}
          attachmentsError={Boolean(attachmentsQuery.error)}
          error={error}
          platform={platform}
          playerName={playerName}
          statisticsHref={playerHref + "/statistics"}
          analysisReturnHref={analysisReturnHref}
          selectedWeaponId={activeWeaponId}
          selectedAttachmentId={activeAttachmentId}
          onSelectWeapon={(weaponId) => {
            router.push(
              buildAnalysisSelectionHref(playerHref, searchParams.toString(), {
                weaponId,
                attachmentId: null,
              }),
              { scroll: false },
            );
          }}
          onSelectAttachment={(attachmentId) => {
            router.push(
              buildAnalysisSelectionHref(playerHref, searchParams.toString(), {
                weaponId: activeWeaponId,
                attachmentId,
              }),
              { scroll: false },
            );
          }}
          matchHref={(matchId) => playerHref + "/matches/" + encodeURIComponent(matchId)}
          onRefresh={() => playerQuery.refetch()}
          overview={overview}
          actions={
            playerQuery.data ? (
              <div className={styles.playerActions}>
                <FavoritePlayerAction
                  platform={platform}
                  accountId={accountId}
                  playerName={playerQuery.data.player_name}
                  isAuthenticated={isAuthenticated}
                  isFavorite={isFavorite}
                  isDefault={isDefault}
                  isLoading={
                    toggleFavoriteMutation.isPending ||
                    toggleDefaultMutation.isPending
                  }
                  onToggleFavorite={() => toggleFavoriteMutation.mutate()}
                  onToggleDefault={() => toggleDefaultMutation.mutate()}
                />
              </div>
            ) : null
          }
        />
      </main>
    </AppShell>
  );
}
