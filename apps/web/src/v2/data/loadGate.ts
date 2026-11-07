/**
 * First-load gate for the player page (round 11: "no incomplete statistics").
 *
 * The page is revealed only when every section it opens with has its final answer:
 * profile, season, ranked, lifetime, recent matches, weapon analytics, the selected weapon's
 * parts — and the server has finished analysing the recent matches (nothing in flight), so the
 * first render is never a half-counted sample. A failed request (after the in-request 429/5xx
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
  /** 세부 통계 data (combat, mastery, newest match combat) has answered or failed; never blocks on failure. */
  detail: boolean;
  /** Selected weapon's parts; "none" when the player has no gun to select. */
  attachments: "loading" | "failed" | "loaded" | "none";
  /** Server-side analysis of the recent matches; null when unknown yet. */
  analysis: (AnalysisProgress & { inFlight: boolean }) | null;
  /** The analysis wait ran past ANALYSIS_MAX_WAIT_MS (the page then opens with live progress). */
  analysisWaitedOut: boolean;
}

export type GateStatus = "loading" | "failed" | "ready";

export interface GateResult {
  status: GateStatus;
  steps: GateStep[];
  failed: string[];
}

/** The 세부 통계 data is loaded with the opening sections, but only this long: a slow check must not hold the page. */
export const DETAIL_MAX_WAIT_MS = 8_000;

/** Longest the loading screen waits for server-side match analysis before opening the page. */
export const ANALYSIS_MAX_WAIT_MS = 180_000;

const settled = (q: GateQuery) => q.isFetched || q.isError;

export function evaluateLoadGate(input: GateInput): GateResult {
  const analysisDone = input.analysis ? !input.analysis.inFlight || input.analysisWaitedOut : false;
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
    { key: "detail", label: "세부 통계", done: input.detail },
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
export function estimateRemainingSeconds(samples: readonly EtaSample[], total: number): number | null {
  const last = samples[samples.length - 1];
  if (!last) return null;
  const remaining = Math.max(0, total - last.ready);
  if (remaining === 0) return null;
  const first = samples.find((s) => s.ready < last.ready);
  let perMatch = DEFAULT_SECONDS_PER_MATCH;
  if (first) {
    const observed = (last.at - first.at) / 1000 / (last.ready - first.ready);
    if (Number.isFinite(observed) && observed > 0) perMatch = observed;
  }
  return Math.max(1, Math.ceil(remaining * perMatch));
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
