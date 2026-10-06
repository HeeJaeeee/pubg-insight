import { useTranslations } from "@/i18n/useTranslations";
import type { RecentMatch } from "@/api/product";
import { buildPlacementPoints } from "@/api/statistics";

import styles from "@/ui/product/recent-performance-overview.module.css";

export interface RecentPerformanceOverviewProps {
  matches: readonly RecentMatch[];
}

function dateLabel(value: string | null): string {
  if (!value) return "날짜 정보 없음";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "날짜 정보 없음";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return month + "." + day;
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

export function RecentPerformanceOverview({
  matches,
}: RecentPerformanceOverviewProps) {
    const t = useTranslations();
  const points = buildPlacementPoints(matches);
  const drawable = points
    .map((point, sortedIndex) => ({ ...point, sortedIndex }))
    .filter(
      (point): point is typeof point & { placement: number } =>
        point.placement != null,
    );
  const denominator = Math.max(points.length - 1, 1);
  const coordinates = drawable.map((point) => {
    const x = 28 + (point.sortedIndex / denominator) * 584;
    const boundedPlacement = Math.min(Math.max(point.placement, 1), 100);
    const y = 18 + ((boundedPlacement - 1) / 99) * 116;
    return { ...point, x, y };
  });
  const linePoints = coordinates.map((point) => `${point.x},${point.y}`).join(" ");
  const matchById = new Map(matches.map((match) => [match.match_id, match]));

  if (matches.length === 0) return null;

  return (
    <section
      className={styles.overview}
      aria-label={t('최근 경기 흐름')}
      data-p24-role="recent-performance"
    >
      <header className={styles.header}>
        <h2 className={styles.title}>{t('최근 경기 흐름')}</h2>
        <span className={styles.count}>
          배치 정보 {drawable.length}/{matches.length}{t('경기')}</span>
      </header>

      <div className={styles.chartFrame}>
        <svg
          className={styles.chart}
          viewBox="0 0 640 152"
          role="img"
          aria-label={t('최근 경기 배치 흐름')}
        >
          <title>{t('최근 경기 배치 흐름')}</title>
          <line className={styles.guide} x1="28" y1="18" x2="612" y2="18" />
          <line className={styles.guide} x1="28" y1="76" x2="612" y2="76" />
          <line className={styles.guide} x1="28" y1="134" x2="612" y2="134" />
          {coordinates.length > 1 ? (
            <polyline
              className={styles.line}
              points={linePoints}
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          {coordinates.map((point) => {
            const match = matchById.get(point.matchId);
            return (
              <circle
                key={`${point.matchId}-${point.sortedIndex}`}
                className={styles.point}
                data-state={match?.state ?? "ready"}
                cx={point.x}
                cy={point.y}
                r="5"
              >
                <title>
                  {dateLabel(point.endedAt)} {point.placement}위
                </title>
              </circle>
            );
          })}
        </svg>
      </div>

      <ol className={styles.accessibleList} role="list" aria-label={t('최근 경기 흐름 데이터')}>
        {points.map((point) => {
          const match = matchById.get(point.matchId);
          const state = match ? stateLabel(match.state) : null;
          return (
            <li key={`${point.matchId}-${point.sourceIndex}`}>
              {dateLabel(point.endedAt)}{" "}
              {point.placement != null ? `${point.placement}위` : "배치 정보 없음"}
              {state ? `, ${state}` : ""}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

RecentPerformanceOverview.displayName = "RecentPerformanceOverview";
