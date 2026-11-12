/**
 * First-load gate for the player page (round 11: "no incomplete statistics"; relaxed for the match
 * analysis by ADR 0013).
 *
 * The page is revealed when every section it opens with has its final answer:
 * profile, season, ranked, lifetime, recent matches, weapon analytics, the selected weapon's
 * parts — and the server has analysed the newest PARTIAL_REVEAL_MATCHES recent matches (or all of
 * them when there are fewer); the rest keep arriving and update the opened page in place. A failed request (after the in-request 429/5xx
 * backoff) keeps the loading screen with a retry, instead of revealing a page with holes.
 */

export interface GateQuery {
  isFetched: boolean;
  isError: boolean;
}

export interface GateStep {
  key: string;
  label: string;
  done: boolean;
  failed?: boolean;
}

export interface AnalysisProgress {
  ready: number;
  total: number;
}

export interface GateInput {
  player: GateQuery & { hasData: boolean };
  season: GateQuery;
  ranked: GateQuery;
  lifetime: GateQuery;
  matches: GateQuery;
  weapons: GateQuery & { hasData: boolean };
  /** Selected weapon's parts; "none" when the player has no gun to select. */
  attachments: "loading" | "failed" | "loaded" | "none";
  /**
   * Server-side analysis of the recent matches; null when unknown yet. `partial`: enough of the
   * newest matches are analysed to open the page while the rest keep arriving (see partialRevealReady).
   */
  analysis: (AnalysisProgress & { inFlight: boolean; partial?: boolean }) | null;
  /** The analysis wait ran past ANALYSIS_MAX_WAIT_MS (the page then opens with live progress). */
  analysisWaitedOut: boolean;
}

export type GateStatus = "loading" | "failed" | "ready";

export interface GateResult {
  status: GateStatus;
  steps: GateStep[];
  failed: string[];
}

/** Longest the loading screen waits for server-side match analysis before opening the page. */
export const ANALYSIS_MAX_WAIT_MS = 180_000;

const settled = (q: GateQuery) => q.isFetched || q.isError;

/**
 * Newest matches that must be analysed before the page opens; the rest keep arriving behind it
 * (user decision 2026-11-12, replaces "open only when every recent match is analysed", ADR 0013).
 */
export const PARTIAL_REVEAL_MATCHES = 8;

/** Matches the page waits for before it opens: the partial target, or all of them when there are fewer. */
export function revealTarget(total: number): number {
  return Math.min(PARTIAL_REVEAL_MATCHES, Math.max(0, total));
}

/**
 * True when both the match list and the weapon analytics already cover the newest
 * PARTIAL_REVEAL_MATCHES matches (analysis runs newest first, so the analysed ones are the newest).
 */
export function partialRevealReady(ready: number, total: number, weaponsPending: number): boolean {
  const need = revealTarget(total);
  return need > 0 && ready >= need && total - Math.max(0, weaponsPending) >= need;
}

/**
 * Time until the page opens, from an estimate for the whole analysis. Only the player's own work
 * that opening early skips is taken off: the server estimate is the larger of the player's own work
 * and the queue ahead of the player's last job, and a queue wait is not shortened by opening early,
 * so scaling the whole estimate would run the countdown out while the page is still waiting.
 * `perMatchSeconds` is the observed (or default) throughput across all workers.
 */
export function revealEtaSeconds(fullSeconds: number, ready: number, total: number, perMatchSeconds = DEFAULT_SECONDS_PER_MATCH): number {
  const need = revealTarget(total);
  const skipped = Math.max(0, total - Math.max(ready, need)) * perMatchSeconds;
  const own = Math.max(0, need - ready) * perMatchSeconds;
  return Math.max(1, Math.ceil(Math.max(own, fullSeconds - skipped)));
}

export function evaluateLoadGate(input: GateInput): GateResult {
  const analysisDone = input.analysis ? !input.analysis.inFlight || Boolean(input.analysis.partial) || input.analysisWaitedOut : false;
  const weaponsDone = input.weapons.hasData || input.weapons.isError;
  // Parts depend on the weapon list and the match analysis: while either is still running, an
  // early "none"/"loaded" is provisional (the lead gun can change), so it must not show as done.
  const partsDone = input.attachments !== "loading" && weaponsDone && analysisDone;
  const steps: GateStep[] = [
    { key: "player", label: "플레이어", done: input.player.hasData, failed: input.player.isError },
    { key: "season", label: "이번 시즌", done: settled(input.season), failed: input.season.isError },
    { key: "ranked", label: "랭크", done: settled(input.ranked), failed: input.ranked.isError },
    { key: "lifetime", label: "통산 기록", done: settled(input.lifetime), failed: input.lifetime.isError },
    { key: "matches", label: "최근 경기", done: settled(input.matches), failed: input.matches.isError },
    { key: "analysis", label: "경기 분석", done: analysisDone },
    { key: "weapons", label: "무기 분석", done: weaponsDone, failed: input.weapons.isError },
    {
      key: "parts",
      label: "파츠 분석",
      done: partsDone,
      failed: input.attachments === "failed",
    },
  ];
  const failed = steps.filter((s) => s.failed).map((s) => s.label);
  if (failed.length > 0 && steps.every((s) => s.done)) return { status: "failed", steps, failed };
  return { status: steps.every((s) => s.done) ? "ready" : "loading", steps, failed };
}

/**
 * No analysis progress for this long while work remains = stalled: the loading screen stops
 * counting and offers to open what is ready (instead of a countdown that keeps restarting).
 */
export const ANALYSIS_STALL_MS = 45_000;

/** Countdown target for the loading panel (epoch ms) and the progress it was set at. */
export interface EtaDeadline {
  deadline: number;
  ready: number;
}

/**
 * Next countdown target from a fresh estimate. The countdown only moves later when analysis
 * progressed since it was set; otherwise every poll can only keep or shorten it. A server that
 * keeps answering "23 s" without progress therefore counts down once instead of 23 → 20 → 23.
 */
export function nextEtaDeadline(prev: EtaDeadline | null, estimate: { seconds: number; at: number; ready: number }): EtaDeadline {
  const candidate = estimate.at + Math.max(0, estimate.seconds) * 1000;
  if (!prev || estimate.ready > prev.ready) return { deadline: candidate, ready: estimate.ready };
  return { deadline: Math.min(prev.deadline, candidate), ready: prev.ready };
}

/** Assumed server throughput before any progress has been observed (telemetry download + parse). */
export const DEFAULT_SECONDS_PER_MATCH = 2.5;

export interface EtaSample {
  at: number;
  ready: number;
}

/**
 * Remaining analysis time in seconds, from the observed rate between the first and latest
 * progress samples; falls back to DEFAULT_SECONDS_PER_MATCH until progress is seen.
 * Returns null when nothing remains.
 */
export function observedSecondsPerMatch(samples: readonly EtaSample[]): number {
  const last = samples[samples.length - 1];
  const first = last ? samples.find((s) => s.ready < last.ready) : undefined;
  if (last && first) {
    const observed = (last.at - first.at) / 1000 / (last.ready - first.ready);
    if (Number.isFinite(observed) && observed > 0) return observed;
  }
  return DEFAULT_SECONDS_PER_MATCH;
}

export function estimateRemainingSeconds(samples: readonly EtaSample[], total: number): number | null {
  const last = samples[samples.length - 1];
  if (!last) return null;
  const remaining = Math.max(0, total - last.ready);
  if (remaining === 0) return null;
  return Math.max(1, Math.ceil(remaining * observedSecondsPerMatch(samples)));
}

/**
 * The loading screen always shows a time estimate once it has been up this long, whatever it is
 * waiting for (match analysis, weapon analysis, parts), so a long wait never looks frozen.
 */
export const ETA_FORCE_AFTER_MS = 5_000;
/** Fallback estimate: margin + per unfinished section + per match still being analysed. */
export const FALLBACK_ETA_MARGIN_SECONDS = 10;
export const FALLBACK_SECONDS_PER_STEP = 5;
export const FALLBACK_SAFETY_FACTOR = 1.5;

/**
 * Remaining time when neither the server nor the observed progress gives an estimate (e.g. the
 * matches are analysed but weapon or parts analysis is still running). Deliberately generous:
 * a countdown that finishes early is better than one that runs out while the screen is still up.
 */
export function fallbackRemainingSeconds(input: { remainingSteps: number; analysisRemaining: number; weaponsPending: number }): number {
  const steps = Math.max(0, input.remainingSteps);
  const matches = Math.max(0, input.analysisRemaining, input.weaponsPending);
  return Math.ceil(FALLBACK_ETA_MARGIN_SECONDS + steps * FALLBACK_SECONDS_PER_STEP + matches * DEFAULT_SECONDS_PER_MATCH * FALLBACK_SAFETY_FACTOR);
}

/** "40초" / "2분 10초" / "2분" (the loading panel emphasises this value). */
export function formatRemaining(seconds: number, locale = "ko"): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return locale === "en" ? `${s}s` : `${s}초`;
  const m = Math.floor(s / 60);
  if (locale === "en") return s % 60 ? `${m}m ${s % 60}s` : `${m}m`;
  return s % 60 ? `${m}분 ${s % 60}초` : `${m}분`;
}

/** "약 40초" / "약 2분 10초". */
export function formatEta(seconds: number): string {
  if (seconds < 60) return `약 ${seconds}초`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `약 ${m}분 ${s}초` : `약 ${m}분`;
}
