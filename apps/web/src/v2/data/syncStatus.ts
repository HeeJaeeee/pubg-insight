/**
 * Player page status line after the first-load gate opened: the opening analysis is done, but
 * older matches keep arriving (the recent-form graph grows in place) until collection settles.
 *
 * - "loading": something is still being collected and its query is still polling.
 * - "done": nothing left to collect (or the stored snapshot is simply older: it is still complete).
 * - "failed": a section errored, or collection was still unfinished when its polling stopped
 *   (the page would otherwise claim to be updating while nothing updates any more).
 */
import {
  analyticsInFlight,
  MODE_HISTORY_MAX_POLLS,
  playerSummaryInFlight,
  recentMatchesInFlight,
  SERVING_MAX_POLLS,
  type PlayerSummary,
  type RecentMatches,
} from "@/api/product";

export type SyncTone = "loading" | "done" | "failed";

export interface SyncQuery<T> {
  data: T | undefined;
  isError: boolean;
  /** React Query `dataUpdatedAt` count (successful fetches), used for the polling cap. */
  dataUpdateCount: number;
}

export interface SyncInput {
  player: SyncQuery<PlayerSummary>;
  matches: SyncQuery<RecentMatches>;
  weapons: SyncQuery<{ pending_match_count?: number }>;
  /** The selected mode card's stored history, when one is requested. */
  modeHistory?: SyncQuery<RecentMatches> | null;
}

type Part = { inFlight: boolean; stalled: boolean; isError: boolean };

function part<T>(q: SyncQuery<T> | null | undefined, inFlight: (d: T) => boolean, cap: number): Part | null {
  if (!q) return null;
  if (q.isError) return { inFlight: false, stalled: false, isError: true };
  // no answer yet: the first request is still on its way
  if (q.data === undefined) return { inFlight: true, stalled: false, isError: false };
  const busy = inFlight(q.data);
  return { inFlight: busy, stalled: busy && q.dataUpdateCount >= cap, isError: false };
}

export function syncStatusOf(input: SyncInput): SyncTone {
  const parts = [
    part(input.player, (d) => d.state === "pending" || (d.state !== "stale" && playerSummaryInFlight(d)), SERVING_MAX_POLLS),
    part(input.matches, (d) => d.state !== "stale" && recentMatchesInFlight(d), SERVING_MAX_POLLS),
    part(input.weapons, (d) => analyticsInFlight(d), SERVING_MAX_POLLS),
    part(input.modeHistory, (d) => d.state !== "stale" && recentMatchesInFlight(d), MODE_HISTORY_MAX_POLLS),
  ].filter((p): p is Part => p !== null);

  if (parts.some((p) => p.isError || p.stalled)) return "failed";
  if (parts.some((p) => p.inFlight)) return "loading";
  return "done";
}
