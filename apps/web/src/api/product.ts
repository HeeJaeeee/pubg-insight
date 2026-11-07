import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { productQueryKeys } from "@/api/queryKeys";
import type { components, paths } from "../../../../contracts/generated/api.d.ts";

export type { components, paths };
export type PlayerSummary = components["schemas"]["PlayerSummaryResponse"];
export type RecentMatches = components["schemas"]["RecentMatchesResponse"];
export type RecentMatch = components["schemas"]["RecentMatchSummary"];
export type MatchDetail = components["schemas"]["MatchDetailResponse"];
export type MatchCombat = components["schemas"]["MatchCombatResponse"];
export type CombatEvent = components["schemas"]["CombatEventSummary"];
export type PlayerCombat = components["schemas"]["PlayerCombatResponse"];
export type MapPoint = components["schemas"]["MapPoint"];
export type MatchReplay = components["schemas"]["MatchReplayResponse"];
export type PlayerMastery = components["schemas"]["PlayerMasteryResponse"];
export type WeaponMastery = components["schemas"]["WeaponMasterySummary"];
export type Leaderboard = components["schemas"]["LeaderboardResponse"];
export type LeaderboardEntry = components["schemas"]["LeaderboardEntry"];
export type MatchParticipant = components["schemas"]["MatchParticipantSummary"];
export type SeasonSummary = components["schemas"]["SeasonSummaryResponse"];
export type RankedSummary = components["schemas"]["RankedSummaryResponse"];
export type LifetimeSummary = components["schemas"]["LifetimeSummaryResponse"];
export type WeaponAnalytics = components["schemas"]["WeaponAnalytics"];
export type WeaponAnalyticsCollection =
  components["schemas"]["WeaponAnalyticsCollection"];
export type AttachmentAnalytics = components["schemas"]["AttachmentAnalytics"];
export type AttachmentAnalyticsCollection =
  components["schemas"]["AttachmentAnalyticsCollection"];
export type AnalysisProvenance = components["schemas"]["AnalysisProvenance"];
export type ServingState =
  components["schemas"]["PlayerSummaryResponse"]["state"];

export const PUBLIC_PRODUCT_STALE_TIME_MS = 5 * 60 * 1000;
export const PUBLIC_PRODUCT_GC_TIME_MS = 24 * 60 * 60 * 1000;

const PUBLIC_PRODUCT_QUERY_POLICY = {
  staleTime: PUBLIC_PRODUCT_STALE_TIME_MS,
  gcTime: PUBLIC_PRODUCT_GC_TIME_MS,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  retry: false,
} as const;

/**
 * Exact bounded refetch policy for serving states:
 * - pending -> 1500 ms
 * - partial -> 3000 ms
 * - ready/stale/other -> false
 */
export function getServingRefetchInterval(
  state?: string | null
): number | false {
  if (state === "pending") {
    return 1500;
  }
  if (state === "partial") {
    return 3000;
  }
  return false;
}

/**
 * Serving polls stop after this many refetches (~2–3 min) even when the server never reports a
 * settled state, so an abandoned tab cannot poll forever.
 */
export const SERVING_MAX_POLLS = 60;

/**
 * Poll interval for a serving response. `partial` is also a final state (matches whose telemetry
 * had issues stay partial for good), so it is polled only while the payload says work is still in
 * flight; `pending` always polls. Both stop after SERVING_MAX_POLLS refetches.
 */
export function getServingPollInterval(state: string | null | undefined, inFlight: boolean, updateCount: number): number | false {
  if (updateCount >= SERVING_MAX_POLLS) return false;
  if (state === "partial" && !inFlight) return false;
  return getServingRefetchInterval(state);
}

/** Whether a recent-matches list is still growing or has matches mid-ingestion. */
export function recentMatchesInFlight(data: RecentMatches | undefined): boolean {
  if (!data) return true;
  return (data.unresolved_match_count ?? 0) > 0 || (data.matches ?? []).some((m) => m.state === "pending");
}

/** Whether the player summary still has discovered matches that are neither ready nor partial. */
export function playerSummaryInFlight(data: PlayerSummary | undefined): boolean {
  if (!data) return true;
  return data.ready_match_count + data.partial_match_count < data.discovered_match_count;
}

/** Weapon/attachment analytics: in flight while the server reports matches still being ingested. */
export function analyticsInFlight(data: { pending_match_count?: number } | undefined): boolean {
  if (!data) return true;
  // older API builds omit the count: keep polling (bounded by SERVING_MAX_POLLS)
  return data.pending_match_count === undefined ? true : data.pending_match_count > 0;
}

const BACKOFF_STATUSES = new Set([429, 502, 503, 504]);
const BACKOFF_MAX_ATTEMPTS = 3;
const BACKOFF_MAX_DELAY_MS = 15_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Delay before retry `attempt` (0-based): the server's Retry-After when given, else exponential. */
export function backoffDelayMs(attempt: number, retryAfterHeader: string | null | undefined): number {
  const retryAfter = Number(retryAfterHeader);
  const base = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 800 * 2 ** attempt;
  return Math.min(base, BACKOFF_MAX_DELAY_MS);
}

/**
 * Run a product GET; a rate limit (429) or a transient gateway error is retried inside the same
 * query attempt, honouring Retry-After, instead of surfacing an error that would render a section
 * empty. React-query's own `retry` stays `false`, so a real failure still shows promptly.
 */
export async function requestWithBackoff<T>(
  call: () => Promise<{ data?: T; error?: unknown; response?: Response }>,
  message: string,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const { data, error, response } = await call();
    if (data !== undefined && data !== null && !error) return data;
    const status = response?.status ?? 0;
    if (BACKOFF_STATUSES.has(status) && attempt < BACKOFF_MAX_ATTEMPTS) {
      await sleep(backoffDelayMs(attempt, response?.headers?.get("Retry-After")) + Math.random() * 250);
      continue;
    }
    // keep the HTTP status on the thrown value so the UI can tell "busy" from "not found"
    // (non-enumerable, so the error body itself is unchanged for callers that compare it)
    const failure = error && typeof error === "object" ? error : new Error(message);
    if ((failure as { status?: number }).status === undefined) {
      Object.defineProperty(failure, "status", { value: status, enumerable: false });
    }
    throw failure;
  }
}

/** Whether a thrown product error means the service is overloaded or unreachable right now. */
export function isBusyError(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status ?? 0;
  return status === 0 || status === 502 || status === 503 || status === 504;
}

/** Why a busy error happened: PUBG's data service (UPSTREAM_*), no connection at all, or plain overload. */
export function busyCause(error: unknown): "upstream" | "network" | "crowded" {
  const e = error as { status?: number; detail?: { code?: string } } | null;
  if (e?.detail?.code?.startsWith("UPSTREAM_")) return "upstream";
  return (e?.status ?? 0) === 0 ? "network" : "crowded";
}

export async function fetchPlayerSummary(
  platform: string,
  playerName: string
): Promise<PlayerSummary> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}",
    {
      params: { path: { platform, player_name: playerName } },
    }), "Failed to fetch player summary");
}

export type PlayerRefresh = components["schemas"]["PlayerRefreshResponse"];

/** Remaining manual-refresh cooldown for a player (never calls the PUBG API). */
export async function fetchPlayerRefreshStatus(platform: string, playerName: string): Promise<PlayerRefresh> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}/refresh", {
    params: { path: { platform, player_name: playerName } },
  }), "Failed to fetch refresh status");
}

/**
 * Queue a manual refresh. A running cooldown (HTTP 429) is a normal answer, returned as
 * `status: "cooldown"` with `retry_after_seconds`, not thrown.
 */
export async function requestPlayerRefresh(platform: string, playerName: string): Promise<PlayerRefresh> {
  const { data, error, response } = await apiClient.POST("/api/v1/players/{platform}/{player_name}/refresh", {
    params: { path: { platform, player_name: playerName } },
  });
  if (data) return data;
  if (response.status === 429 && error && typeof error === "object" && "status" in error) return error as PlayerRefresh;
  throw error || new Error("Failed to request refresh");
}

export function playerRefreshQueryOptions(platform: string, playerName: string) {
  return queryOptions({
    queryKey: productQueryKeys.refresh(platform, playerName),
    queryFn: () => fetchPlayerRefreshStatus(platform, playerName),
    staleTime: 15_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** Per-mode recent list: ranked (`competitive`) or normal (`official`) × a game mode. */
export type RecentMatchesMode = {
  matchType: NonNullable<RecentMatches["match_type"]>;
  gameMode: "solo" | "solo-fpp" | "duo" | "duo-fpp" | "squad" | "squad-fpp";
};

export async function fetchRecentMatches(
  platform: string,
  playerName: string,
  mode?: RecentMatchesMode | null
): Promise<RecentMatches> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}/matches",
    {
      params: {
        path: { platform, player_name: playerName },
        query: mode ? { match_type: mode.matchType, game_mode: mode.gameMode } : undefined,
      },
    }), "Failed to fetch recent matches");
}

export async function fetchSeasonSummary(
  platform: string,
  playerName: string,
  seasonId: string
): Promise<SeasonSummary> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}/seasons/{season_id}",
    {
      params: {
        path: {
          platform,
          player_name: playerName,
          season_id: seasonId,
        },
      },
    }), "Failed to fetch season summary");
}

export async function fetchRankedSummary(
  platform: string,
  playerName: string,
  seasonId: string
): Promise<RankedSummary> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}/seasons/{season_id}/ranked",
    {
      params: {
        path: {
          platform,
          player_name: playerName,
          season_id: seasonId,
        },
      },
    }), "Failed to fetch ranked summary");
}

export async function fetchLifetimeSummary(
  platform: string,
  playerName: string
): Promise<LifetimeSummary> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}/lifetime",
    {
      params: { path: { platform, player_name: playerName } },
    }), "Failed to fetch lifetime summary");
}

export async function fetchMatchDetail(
  platform: string,
  matchId: string
): Promise<MatchDetail> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/matches/{platform}/{match_id}",
    {
      params: { path: { platform, match_id: matchId } },
    }), "Failed to fetch match detail");
}

export async function fetchWeaponAnalytics(
  platform: string,
  playerName: string
): Promise<WeaponAnalyticsCollection> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}/weapons",
    {
      params: { path: { platform, player_name: playerName } },
    }), "Failed to fetch weapon analytics");
}

export async function fetchAttachmentAnalytics(
  platform: string,
  playerName: string,
  weaponItemId: string
): Promise<AttachmentAnalyticsCollection> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments",
    {
      params: {
        path: {
          platform,
          player_name: playerName,
          weapon_item_id: weaponItemId,
        },
      },
    }), "Failed to fetch attachment analytics");
}

export function playerQueryOptions(platform: string, playerName: string) {
  return queryOptions({
    queryKey: productQueryKeys.player(platform, playerName),
    queryFn: () => fetchPlayerSummary(platform, playerName),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
    refetchInterval: (query) =>
      getServingPollInterval(query.state.data?.state, playerSummaryInFlight(query.state.data), query.state.dataUpdateCount),
  });
}

/** Polls for older history collection this many times at most (~3 min), then stops. */
export const MODE_HISTORY_MAX_POLLS = 60;

export function recentMatchesQueryOptions(
  platform: string,
  playerName: string,
  mode?: RecentMatchesMode | null
) {
  return queryOptions({
    queryKey: mode
      ? ([...productQueryKeys.matches(platform, playerName), mode.matchType, mode.gameMode] as const)
      : productQueryKeys.matches(platform, playerName),
    queryFn: () => fetchRecentMatches(platform, playerName, mode),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
    refetchInterval: (query) =>
      mode && query.state.dataUpdateCount >= MODE_HISTORY_MAX_POLLS
        ? false
        : getServingPollInterval(query.state.data?.state, recentMatchesInFlight(query.state.data), query.state.dataUpdateCount),
  });
}

export function seasonSummaryQueryOptions(
  platform: string,
  playerName: string,
  seasonId: string
) {
  return queryOptions({
    queryKey: productQueryKeys.season(platform, playerName, seasonId),
    queryFn: () => fetchSeasonSummary(platform, playerName, seasonId),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
  });
}

export function rankedSummaryQueryOptions(
  platform: string,
  playerName: string,
  seasonId: string
) {
  return queryOptions({
    queryKey: productQueryKeys.ranked(platform, playerName, seasonId),
    queryFn: () => fetchRankedSummary(platform, playerName, seasonId),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
  });
}

export function lifetimeSummaryQueryOptions(
  platform: string,
  playerName: string
) {
  return queryOptions({
    queryKey: productQueryKeys.lifetime(platform, playerName),
    queryFn: () => fetchLifetimeSummary(platform, playerName),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
  });
}


/** Marks a request the person did not ask for (data kept warm for a view they may open): it never shows the security check. */
export const BACKGROUND_HEADER = "x-pubg-background";
const backgroundHeaders = (background: boolean) => (background ? { [BACKGROUND_HEADER]: "1" } : undefined);

export async function fetchMatchCombat(platform: string, matchId: string, accountId: string | null, background = false): Promise<MatchCombat> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/matches/{platform}/{match_id}/combat", {
    headers: backgroundHeaders(background),
    params: { path: { platform, match_id: matchId }, query: accountId ? { account_id: accountId } : {} },
  }), "Failed to fetch match combat");
}

export async function fetchPlayerCombat(platform: string, playerName: string, background = false): Promise<PlayerCombat> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}/combat", {
    headers: backgroundHeaders(background),
    params: { path: { platform, player_name: playerName } },
  }), "Failed to fetch player combat");
}

export async function fetchMatchReplay(platform: string, matchId: string, accountId: string | null): Promise<MatchReplay> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/matches/{platform}/{match_id}/replay", {
    params: { path: { platform, match_id: matchId }, query: accountId ? { account_id: accountId } : {} },
  }), "Failed to fetch match replay");
}

export async function fetchPlayerMastery(platform: string, playerName: string, background = false): Promise<PlayerMastery> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/players/{platform}/{player_name}/mastery", {
    headers: backgroundHeaders(background),
    params: { path: { platform, player_name: playerName } },
  }), "Failed to fetch mastery");
}

export async function fetchLeaderboard(shard: string, gameMode: string): Promise<Leaderboard> {
  return requestWithBackoff(() => apiClient.GET("/api/v1/leaderboards/{shard}/{game_mode}", {
    params: { path: { shard, game_mode: gameMode } },
  }), "Failed to fetch leaderboard");
}

export function matchReplayQueryOptions(platform: string, matchId: string, accountId: string | null) {
  return queryOptions({
    queryKey: productQueryKeys.matchReplay(platform, matchId, accountId),
    queryFn: () => fetchMatchReplay(platform, matchId, accountId),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
    refetchInterval: (query) => getServingPollInterval(query.state.data?.state, true, query.state.dataUpdateCount),
  });
}

export function playerMasteryQueryOptions(platform: string, playerName: string, background = false) {
  return queryOptions({
    queryKey: productQueryKeys.mastery(platform, playerName),
    queryFn: () => fetchPlayerMastery(platform, playerName, background),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
  });
}

export function leaderboardQueryOptions(shard: string, gameMode: string) {
  return queryOptions({
    queryKey: productQueryKeys.leaderboard(shard, gameMode),
    queryFn: () => fetchLeaderboard(shard, gameMode),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
  });
}

export function matchCombatQueryOptions(platform: string, matchId: string, accountId: string | null, background = false) {
  return queryOptions({
    queryKey: productQueryKeys.matchCombat(platform, matchId, accountId),
    queryFn: () => fetchMatchCombat(platform, matchId, accountId, background),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
    refetchInterval: (query) => getServingPollInterval(query.state.data?.state, true, query.state.dataUpdateCount),
  });
}

export function playerCombatQueryOptions(platform: string, playerName: string, background = false) {
  return queryOptions({
    queryKey: productQueryKeys.combat(platform, playerName),
    queryFn: () => fetchPlayerCombat(platform, playerName, background),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
    refetchInterval: (query) => getServingPollInterval(query.state.data?.state, true, query.state.dataUpdateCount),
  });
}

export function matchDetailQueryOptions(platform: string, matchId: string) {
  return queryOptions({
    queryKey: productQueryKeys.matchDetail(platform, matchId),
    queryFn: () => fetchMatchDetail(platform, matchId),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
    refetchInterval: (query) => getServingPollInterval(query.state.data?.state, true, query.state.dataUpdateCount),
  });
}

export function weaponAnalyticsQueryOptions(
  platform: string,
  playerName: string
) {
  return queryOptions({
    queryKey: productQueryKeys.weapons(platform, playerName),
    queryFn: () => fetchWeaponAnalytics(platform, playerName),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
    refetchInterval: (query) =>
      getServingPollInterval(query.state.data?.state, analyticsInFlight(query.state.data), query.state.dataUpdateCount),
  });
}

export function attachmentAnalyticsQueryOptions(
  platform: string,
  playerName: string,
  weaponItemId: string
) {
  return queryOptions({
    queryKey: productQueryKeys.attachments(platform, playerName, weaponItemId),
    queryFn: () =>
      fetchAttachmentAnalytics(platform, playerName, weaponItemId),
    ...PUBLIC_PRODUCT_QUERY_POLICY,
    refetchInterval: (query) =>
      getServingPollInterval(query.state.data?.state, analyticsInFlight(query.state.data), query.state.dataUpdateCount),
  });
}
