import styles from "@/ui/compositions/compositions.module.css";

export const FOUNDATION_STATES = [
  "loading",
  "cached-refreshing",
  "partial",
  "empty",
  "sparse",
  "normal",
  "dense",
  "error",
  "stale",
  "unknown-item",
  "long-name",
] as const;

export type FoundationState = (typeof FOUNDATION_STATES)[number];
export type NoticeState = Exclude<FoundationState, "normal" | "dense" | "long-name">;

export interface StateNoticeProps {
  state: NoticeState;
  detail?: string;
}

const COPY: Record<NoticeState, string> = {
  loading: "전적 데이터를 불러오는 중",
  "cached-refreshing": "마지막 분석 결과를 보여드리며 최신 기록을 확인하고 있습니다.",
  partial: "일부 경기 기록을 제외하고 분석했습니다.",
  empty: "분석할 경기 데이터가 없습니다.",
  sparse: "분석할 경기 수가 적습니다.",
  error: "데이터를 불러오지 못했습니다.",
  stale: "최신 기록을 확인하지 못했습니다.",
  "unknown-item": "알 수 없는 PUBG 아이템",
};

const TONE: Record<NoticeState, "info" | "warning" | "danger"> = {
  loading: "info",
  "cached-refreshing": "info",
  partial: "warning",
  empty: "info",
  sparse: "warning",
  error: "danger",
  stale: "warning",
  "unknown-item": "warning",
};

export function StateNotice({ state, detail }: StateNoticeProps) {
  const role = state === "error" ? "alert" : "status";
  return (
    <div
      role={role}
      data-state={state}
      data-tone={TONE[state]}
      className={styles.stateNotice}
    >
      <strong>{COPY[state]}</strong>
      {detail && state !== "unknown-item" ? <span>{detail}</span> : null}
    </div>
  );
}

StateNotice.displayName = "StateNotice";
