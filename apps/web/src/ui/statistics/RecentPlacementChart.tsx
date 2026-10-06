import { useTranslations } from "@/i18n/useTranslations";
import type { RecentMatch } from "@/api/product";
import {
  buildPlacementDistribution,
  buildPlacementPoints,
} from "@/api/statistics";
import { StateNotice } from "@/ui/compositions/StateNotice";
import styles from "@/ui/statistics/statistics.module.css";

export interface RecentPlacementChartProps {
  matches: readonly RecentMatch[];
}

function placementLabel(value: number | null): string {
  return value == null ? "—" : `${value}위`;
}

export function RecentPlacementChart({ matches }: RecentPlacementChartProps) {
    const t = useTranslations();
  const points = buildPlacementPoints(matches);
  const drawable = points.filter(
    (point): point is typeof point & { placement: number } => point.placement != null
  );
  const denominator = Math.max(points.length - 1, 1);
  const distribution = buildPlacementDistribution(matches);
  const maxDistributionCount = Math.max(
    ...distribution.map((bin) => bin.count),
    1
  );

  return (
    <section className={styles.section} aria-labelledby="recent-placement-title">
      <div className={styles.sectionHeader}>
        <div>
          <h2 id="recent-placement-title" className={styles.sectionTitle}>
            최근 경기 배치
          </h2>
        </div>
        <span className={styles.muted}>{t('최근 경기 배치 흐름')}</span>
      </div>

      {points.length === 0 ? (
        <StateNotice state="empty" detail={t('최근 경기 기록이 없습니다.')} />
      ) : (
        <>
          <div className={styles.chartLayout}>
          <div className={styles.chartFrame}>
          <svg
            className={styles.chart}
            viewBox="0 0 640 220"
            role="img"
            aria-label={t('최근 경기 배치 추이')}
          >
            <title>{t('최근 경기 배치 추이')}</title>
            <line className={styles.chartGuide} x1="36" y1="24" x2="620" y2="24" />
            <line className={styles.chartGuide} x1="36" y1="108" x2="620" y2="108" />
            <line className={styles.chartGuide} x1="36" y1="192" x2="620" y2="192" />
            {drawable.map((point) => {
              const x = 36 + (point.sourceIndex / denominator) * 584;
              const boundedPlacement = Math.min(Math.max(point.placement, 1), 100);
              const y = 24 + ((boundedPlacement - 1) / 99) * 168;
              return (
                <circle
                  key={`${point.matchId}-${point.sourceIndex}`}
                  className={styles.chartPoint}
                  cx={x}
                  cy={y}
                  r="5"
                >
                  <title>{`${point.endedAt ? point.endedAt.slice(0, 10) : "날짜 없음"} ${point.placement}위`}</title>
                </circle>
              );
            })}
          </svg>
        </div>

        <div className={styles.tableWrap} role="region" tabIndex={0} aria-label={t('최근 경기 배치 데이터 표 (좌우 방향키로 표 스크롤 가능)')}>
          <table className={styles.table} aria-label={t('최근 경기 배치 데이터')}>
            <thead>
              <tr>
                <th scope="col">{t('종료')}</th>
                <th scope="col">{t('배치')}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={`${point.matchId}-${point.sourceIndex}`}>
                  <td>{point.endedAt ? point.endedAt.slice(0, 10) : "—"}</td>
                  <td>{placementLabel(point.placement)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>

        {distribution.length > 0 ? (
          <div className={styles.distributionBlock}>
            <div className={styles.distributionHeader}>
              <span className={styles.sectionLabel}>{t('배치 분포')}</span>
              <span className={styles.muted}>{t('배치 정보가 있는 경기만 집계')}</span>
            </div>
            <div
              className={styles.distribution}
              role="img"
              aria-label={t('최근 경기 배치 분포')}
            >
              {distribution.map((bin) => (
                <div
                  key={bin.placement}
                  className={styles.distributionItem}
                  aria-label={`${bin.placement}위 ${bin.count}경기`}
                >
                  <div className={styles.distributionTrack} aria-hidden="true">
                    <div
                      className={styles.distributionBar}
                      style={{
                        blockSize: `${Math.max(
                          (bin.count / maxDistributionCount) * 100,
                          12
                        )}%`,
                      }}
                    />
                  </div>
                  <strong className={styles.distributionCount}>{bin.count}{t('경기')}</strong>
                  <span className={styles.distributionLabel}>{bin.placement}위</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        </>
      )}
    </section>
  );
}
