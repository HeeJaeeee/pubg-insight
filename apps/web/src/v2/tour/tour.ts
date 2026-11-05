/** First-visit player tour: step table, persistence and skip rules (no React). */
export type TourPage = "player" | "match";
export type TourMode = "next" | "click" | "finish";

export interface TourStep {
  id: string;
  page: TourPage;
  /** CSS selector of the highlighted element */
  target: string;
  pick?: "first" | "last";
  mode: TourMode;
  title: string;
  body: string;
}

export const TOUR_COOKIE = "pi_tour";
export const TOUR_COOKIE_VALUE = "v1";
const STATE_KEY = "pi_tour_state";

export const TOUR_STEPS: readonly TourStep[] = [
  { id: "toggle", page: "player", target: '[data-v2-tour="view-toggle"]', mode: "next", title: "두 가지 모드", body: "**분석**은 총과 경기 내용 분석에 좋고,\n**세부 통계**는 전체 경기 통계 분석에 적합합니다." },
  { id: "bar", page: "player", target: '[data-v2-tour="bar"]', pick: "last", mode: "click", title: "막대 하나가 경기 하나", body: "**막대**를 눌러 최근 경기를 열어보세요." },
  { id: "combat", page: "match", target: '[data-v2-tour="combat"]', mode: "next", title: "교전 지도", body: "내가 **움직인 경로, 킬, 기절 위치**를 볼 수 있습니다." },
  { id: "replay", page: "match", target: '[data-v2-tour="replay"]', mode: "next", title: "2D 리플레이", body: "해당 경기의 **모든 구역을 리플레이**로 볼 수 있습니다." },
  { id: "back", page: "match", target: '[data-v2-tour="match-back"]', mode: "click", title: "전적으로 돌아가기", body: "왼쪽 위 닉네임을 눌러 돌아가세요." },
  { id: "part", page: "player", target: '[data-v2-tour="part"]', mode: "click", title: "파츠 눌러 보기", body: "파츠를 하나 눌러 보세요." },
  { id: "panel", page: "player", target: '[data-v2-tour="part-panel"]', mode: "next", title: "장착했을 때 통계", body: "**장착 경기, 장착률, 장착 시 평균 순위, TOP 10**의\n확률 통계를 볼 수 있습니다." },
  { id: "weapon", page: "player", target: '[data-v2-tour="weapon"][aria-pressed="false"]', mode: "click", title: "다른 총 눌러 보기", body: "아래에서 다른 총을 눌러 보세요." },
  { id: "done", page: "player", target: '[data-v2-tour="nameplate"]', mode: "finish", title: "총을 바꾸면 분석도 바뀝니다", body: "위의 파츠와 수치가 방금 고른 총 기준으로 바뀝니다." },
];

const idx = (id: string) => TOUR_STEPS.findIndex((s) => s.id === id);

export interface TourState {
  player: string;
  step: number;
  skipped: number[];
}

export const startState = (player: string): TourState => ({ player, step: 0, skipped: [] });

/** Where the tour should be when the page changes under it (back from a match, a bar opened a match). */
export function reconcile(state: TourState, page: TourPage): TourState {
  const bar = idx("bar");
  const combat = idx("combat");
  const back = idx("back");
  const part = idx("part");
  if (page === "player" && state.step >= combat && state.step <= back) return { ...state, step: part };
  if (page === "match" && state.step === bar) return { ...state, step: combat };
  return state;
}

/** Marks the current step as not applicable and moves on; null = the tour is over. */
export function skipStep(state: TourState): TourState | null {
  return advance({ ...state, skipped: [...state.skipped, state.step] });
}

export function advance(state: TourState): TourState | null {
  const step = state.step + 1;
  return step >= TOUR_STEPS.length ? null : { ...state, step };
}

/** "3 / 8": position among the steps that apply, so a skipped step never leaves a gap. */
export function progress(state: TourState): { index: number; total: number } {
  const skippedBefore = state.skipped.filter((s) => s < state.step).length;
  return { index: state.step - skippedBefore + 1, total: TOUR_STEPS.length - state.skipped.length };
}

export function findTarget(step: TourStep, root: ParentNode = document): HTMLElement | null {
  const all = root.querySelectorAll<HTMLElement>(step.target);
  if (all.length === 0) return null;
  return (step.pick === "last" ? all[all.length - 1] : all[0]) ?? null;
}

/** Re-arms the tour (Account menu): the next player page starts it from step 1. */
export function resetTour(): void {
  try {
    document.cookie = `${TOUR_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    sessionStorage.removeItem(STATE_KEY);
  } catch {
    /* blocked: nothing to reset */
  }
}

export function tourSeen(): boolean {
  try {
    return document.cookie.split("; ").some((c) => c === `${TOUR_COOKIE}=${TOUR_COOKIE_VALUE}`);
  } catch {
    return false;
  }
}

export function markTourSeen(): void {
  try {
    document.cookie = `${TOUR_COOKIE}=${TOUR_COOKIE_VALUE}; Max-Age=31536000; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    sessionStorage.removeItem(STATE_KEY);
  } catch {
    /* storage or cookies blocked: the tour just shows again next time */
  }
}

export function loadState(): TourState | null {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as TourState) : null;
  } catch {
    return null;
  }
}

export function saveState(state: TourState): void {
  try {
    sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const clamp = (n: number, max: number) => Math.min(Math.max(n, 0), max);

/**
 * The highlighted element's ring (unclamped, the fixed layer clips it) and the four dim panes around it, each edge
 * clamped to the viewport on its own so a target scrolled partly off-screen never grows its hole.
 */
export function holeGeometry(box: Rect, vw: number, vh: number, pad = 4) {
  const top = box.top - pad;
  const left = box.left - pad;
  const bottom = box.top + box.height + pad;
  const right = box.left + box.width + pad;
  const t = clamp(top, vh);
  const b = clamp(bottom, vh);
  const l = clamp(left, vw);
  const r = clamp(right, vw);
  return {
    ring: { top, left, width: right - left, height: bottom - top },
    panes: {
      above: { top: 0, height: t },
      left: { top: t, height: b - t, width: l },
      right: { top: t, height: b - t, left: r },
      below: { top: b },
    },
  };
}
