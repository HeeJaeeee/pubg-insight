"use client";
import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import type { RecentMatch } from "@/api/product";
import { Status } from "@/ui/index";
import styles from "@/ui/product/recent-match-rail.module.css";

export interface RecentMatchRailProps {
  matches: readonly RecentMatch[];
  matchHref?: (matchId: string) => string;
}

function matchTime(value: string | null | undefined): string {
  if (!value) return "시간 정보 없음";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "시간 정보 없음";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return month + "." + day + " " + hour + ":" + minute;
}

function stateLabel(state: RecentMatch["state"]): string | null {
  switch (state) {
    case "partial":
      return "일부 기록";
    case "pending":
      return "확인 중";
    case "stale":
      return "이전 기록";
    default:
      return null;
  }
}

export function RecentMatchRail({
  matches,
  matchHref,
}: RecentMatchRailProps) {
    const t = useTranslations();
  if (matches.length === 0) {
    return <p className={styles.empty}>{t('최근 경기 기록이 없습니다.')}</p>;
  }

  return (
    <div className={styles.rail}>
      <header className={styles.header}>
        <span className={styles.title}>{t('최근 경기')}</span>
        <span className={styles.count}>{matches.length}{t('경기')}</span>
      </header>
      <div role="list" className={styles.list}>
        {matches.map((match) => {
          const placement = match.placement != null ? String(match.placement) + "위" : "—";
          const label = stateLabel(match.state);
          const content = (
            <>
              <span className={styles.topline}>
                <strong className={styles.placement}>{placement}</strong>
                {label ? <Status tone={match.state === "partial" ? "warning" : "info"}>{label}</Status> : null}
              </span>
              <span className={styles.time}>{matchTime(match.ended_at)}</span>
            </>
          );

          return (
            <div key={match.match_id} role="listitem" className={styles.matchItem}>
              {matchHref ? (
                <Link
                  href={matchHref(match.match_id)}
                  className={styles.match}
                  aria-label={placement + " " + matchTime(match.ended_at) + " 경기 상세 보기"}
                >
                  {content}
                </Link>
              ) : (
                <div className={styles.match} aria-label={placement + " " + matchTime(match.ended_at)}>
                  {content}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

RecentMatchRail.displayName = "RecentMatchRail";
