import { useTranslations } from "@/i18n/useTranslations";
import type { AttachmentDenseRow, ComparisonSelection } from "@/api/statistics";
import {
  attachmentById,
  weaponIdentityById,
} from "@/ui/compositions/weaponRegistry";
import styles from "@/ui/statistics/statistics.module.css";

export interface DenseAttachmentTableProps {
  weaponItemId: string;
  rows: readonly AttachmentDenseRow[];
  comparisonSelection: ComparisonSelection;
  onToggleComparison: (operandId: string) => void;
}

function percent(value: number | null): string {
  return value == null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function placement(value: number | null): string {
  return value == null ? "—" : `${value.toFixed(1)}위`;
}

export function DenseAttachmentTable({
  weaponItemId,
  rows,
  comparisonSelection,
  onToggleComparison,
}: DenseAttachmentTableProps) {
    const t = useTranslations();
  const weapon = weaponIdentityById(weaponItemId);
  const weaponName = weapon?.displayName ?? "알 수 없는 무기";

  return (
    <section className={styles.section} aria-labelledby="attachment-statistics-title">
      <div className={styles.sectionHeader}>
        <div>
          <h2 id="attachment-statistics-title" className={styles.sectionTitle}>
            {weaponName} 파츠 상세 통계
          </h2>
        </div>
        <span className={styles.muted} title={t('선택한 무기 컨텍스트만 조회')}>
          {t('선택한 무기 컨텍스트만 조회')}</span>
      </div>

      {rows.length === 0 ? (
        <p className={styles.empty}>{t('선택한 무기의 파츠 분석 데이터가 없습니다.')}</p>
      ) : (
        <div className={styles.tableWrap} role="region" tabIndex={0} aria-label={`${weaponName} 파츠 상세 통계 표 (좌우 방향키로 표 스크롤 가능)`}>
          <table className={styles.table} aria-label={`${weaponName} 파츠 상세 통계`}>
            <thead>
              <tr>
                <th scope="col">{t('파츠')}</th>
                <th scope="col">{t('장착 경기')}</th>
                <th scope="col">{t('무기 사용 경기')}</th>
                <th scope="col">{t('장착률')}</th>
                <th scope="col">{t('평균 배치')}</th>
                <th scope="col">Top 10</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const known = attachmentById(row.attachmentItemId);
                const displayName = known?.displayName ?? "알 수 없는 파츠";
                const compared =
                  comparisonSelection?.kind === "attachment" &&
                  comparisonSelection.parentWeaponItemId === weaponItemId &&
                  comparisonSelection.itemIds.includes(row.attachmentItemId);
                return (
                  <tr key={row.attachmentItemId}>
                    <td>
                      <div className={styles.itemIdentity}>
                        <span className={styles.itemName}>{displayName}</span>
                        <button
                          className={styles.actionButton}
                          type="button"
                          onClick={() => onToggleComparison(row.attachmentItemId)}
                          aria-pressed={compared}
                          aria-label={
                            compared
                              ? `${displayName} 비교 선택 해제`
                              : `${displayName} 비교에 추가`
                          }
                        >
                          {compared ? "비교에서 제거" : "비교에 추가"}
                        </button>
                      </div>
                    </td>
                    <td>{row.attachmentUsageMatchCount}</td>
                    <td>{row.weaponUsageMatchCount}</td>
                    <td className={row.attachmentUsageRate == null ? styles.nullValue : undefined}>
                      {percent(row.attachmentUsageRate)}
                    </td>
                    <td className={row.averagePlacementWhenUsed == null ? styles.nullValue : undefined}>
                      {placement(row.averagePlacementWhenUsed)}
                    </td>
                    <td className={row.top10RateWhenUsed == null ? styles.nullValue : undefined}>
                      {percent(row.top10RateWhenUsed)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
